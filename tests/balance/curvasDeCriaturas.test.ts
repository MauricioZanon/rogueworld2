import { eleccionDelPersonaje } from '../../src/entidades/creacion/creacion';
import { RegistroDePersonajes } from '../../src/entidades/creacion/RegistroDePersonajes';
import EntidadFactory from '../../src/entidades/EntidadFactory';
import { usarTiempo } from '../../src/mapa/meteorologia/meteorologia';
import { IdEntidad } from '../../src/types/types';
import { usarLuzNatural } from '../../src/utils/FOV/luz';
import { crearArena, ResumenDeSimulacion, simular } from './arena';
import { Politica, POLITICAS } from './BotAI';
import {
	criaturasPorNivel, criteriosDeLaCriatura, enemigoTipico, evaluar, PELEAS_DE_LAS_CURVAS, TABIQUE, TOLERANCIA_DE_LAS_CURVAS, TRES_A_LA_VEZ, UN_ENEMIGO_TIPICO
} from './curvas';

/**
 * Cada criatura en su curva (BCO de `specs/archivo/64-balance-del-combate.md`): el enemigo típico de cada nivel se mide en `curvas.test.ts`; acá, todas las
 * demás en el primer nivel en que se las encuentra, la fauna y los personajes armados.
 */

afterAll(() => {
	usarLuzNatural(null);
	usarTiempo(null);
});

const contra = (nivel: number, enemigos: readonly IdEntidad[], politica: Politica): ResumenDeSimulacion =>
	simular(() => crearArena({ jugador: nivel, politica, enemigos, ...(enemigos.length > 1 ? { tabique: TABIQUE } : {}) }), PELEAS_DE_LAS_CURVAS, `criatura ${ nivel } ${ enemigos.join(' ') } ${ politica }`);

describe('cada criatura en su nivel (BCO-1)', () => {

	const FILAS = criaturasPorNivel()
		.flatMap(({ nivel, criaturas }) => criaturas.map((id) => ({ id, nivel, criterios: criteriosDeLaCriatura(id, nivel) })))
		.filter(({ id, nivel, criterios }) => criterios && id !== enemigoTipico(nivel));

	test.each(FILAS.flatMap((fila) => POLITICAS.map((politica) => ({ ...fila, politica }))))('$id, nivel $nivel, $politica', ({ id, nivel, politica, criterios }) => {
		expect(evaluar(criterios[politica], contra(nivel, [id], politica), TOLERANCIA_DE_LAS_CURVAS)).toMatchObject({ cumple: true });
	});

});

describe('la fauna (BCO-3)', () => {

	test.each(['rabbit', 'deer'] as const)('%s | no es peligroso', (id) => {
		expect(contra(1, [id], 'temerario').muertes).toBe(0);
	});

	test.each(['boar', 'wolf'] as const)('%s, solo | un duelo del nivel 1', (id) => {
		expect(evaluar(UN_ENEMIGO_TIPICO.criterios.temerario, contra(1, [id], 'temerario'), TOLERANCIA_DE_LAS_CURVAS)).toMatchObject({ cumple: true });
		expect(evaluar(UN_ENEMIGO_TIPICO.criterios.prudente, contra(1, [id], 'prudente'), TOLERANCIA_DE_LAS_CURVAS)).toMatchObject({ cumple: true });
	});

	test.each(POLITICAS)('la manada de cuatro lobos, %s | tres a la vez del nivel 2', (politica) => {
		const [criterio] = TRES_A_LA_VEZ.criterios[politica];
		expect(evaluar([criterio], contra(2, ['wolf', 'wolf', 'wolf', 'wolf'], politica), TOLERANCIA_DE_LAS_CURVAS)).toMatchObject({ cumple: true });
	});

	test('el oso | es un enemigo de nivel 3 a 4: un duelo con esos perfiles y demasiado para el del 1', () => {
		expect(enemigoTipico(3)).toBe('bear');
		expect(contra(4, ['bear'], 'temerario').victorias).toBeGreaterThanOrEqual(0.85 - TOLERANCIA_DE_LAS_CURVAS);
	});

});

describe('los personajes armados contra un goblin, con el prudente (las decisiones de la spec)', () => {

	test.each(RegistroDePersonajes.todos().map(({ id }) => id))('%s | gana el 80 %% o más', (id) => {
		const jugador = (): ReturnType<typeof EntidadFactory.crearEntidad> => EntidadFactory.crearEntidad('player', eleccionDelPersonaje(id, () => 0));
		const { victorias } = simular(() => crearArena({ jugador, politica: 'prudente', enemigos: ['goblin'] }), PELEAS_DE_LAS_CURVAS, `personaje ${ id }`);

		expect(victorias).toBeGreaterThanOrEqual(0.8);
	});

});
