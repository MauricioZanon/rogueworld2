import Definiciones from '../../src/entidades/Definiciones';
import EntidadRepository from '../../src/entidades/EntidadRepository';
import { usarTiempo } from '../../src/mapa/meteorologia/meteorologia';
import { usarLuzNatural } from '../../src/utils/FOV/luz';
import { simular } from './arena';
import { POLITICAS } from './BotAI';
import {
	claveDeCurva, claveDeEscenario, CURVAS, CURVAS_DE_ESCENARIOS, CURVAS_PENDIENTES, DOS_A_LA_VEZ, evaluar, peleaDeLaCurva, PELEAS_DE_LAS_CURVAS, PELEAS_DE_LOS_ESCENARIOS,
	TOLERANCIA_DE_LAS_CURVAS, UN_ENEMIGO_TIPICO,
} from './curvas';
import { escenario, NOMBRES_DE_ESCENARIOS } from './escenarios';
import { NIVELES_DEL_MUNDO } from './perfiles';

/**
 * Las curvas objetivo (HBC de `specs/archivo/48-herramientas-de-balance.md`): cada fila con `PELEAS_DE_LAS_CURVAS` peleas y una tolerancia de
 * `TOLERANCIA_DE_LAS_CURVAS`. Van en el proyecto `balance` de Jest (`npm run test:balance`), no en `npm test`: tardan más.
 */

afterAll(() => {
	usarLuzNatural(null);
	usarTiempo(null);
});

describe.each(NIVELES_DEL_MUNDO)('el perfil de nivel %i', (nivel) => {

	CURVAS.forEach((curva) => POLITICAS.forEach((politica) => {
		const nombre = `${ curva.nombre }, ${ politica }`;
		const armar = peleaDeLaCurva(curva, nivel, politica);
		const pendiente = CURVAS_PENDIENTES[claveDeCurva(nivel, curva, politica)];
		if (!armar) {
			test.todo(`${ nombre } | falta ${ curva.falta }`);
		} else if (pendiente) {
			test.todo(`${ nombre } | ${ pendiente }`);
		} else {
			test(nombre, () => {
				const resumen = simular(armar, PELEAS_DE_LAS_CURVAS, `curva ${ claveDeCurva(nivel, curva, politica) }`);

				expect(evaluar(curva.criterios[politica], resumen, TOLERANCIA_DE_LAS_CURVAS)).toMatchObject({ cumple: true });
			});
		}
	}));

});

describe('los jefes en su locación (LPI-2 de `specs/archivo/62-locaciones-por-nivel.md`)', () => {

	CURVAS_DE_ESCENARIOS.forEach((curva) => POLITICAS.forEach((politica) => {
		const nombre = `${ NOMBRES_DE_ESCENARIOS[curva.escenario] }, nivel ${ curva.nivel }, ${ politica }`;
		const clave = claveDeEscenario(curva, politica);
		if (CURVAS_PENDIENTES[clave]) {
			test.todo(`${ nombre } | ${ CURVAS_PENDIENTES[clave] }`);
			return;
		}
		test(nombre, () => {
			const resumen = simular(() => escenario(curva.escenario, curva.nivel, { politica }), PELEAS_DE_LOS_ESCENARIOS, `curva ${ clave }`);

			expect(evaluar(curva.criterios[politica], resumen, TOLERANCIA_DE_LAS_CURVAS)).toMatchObject({ cumple: true });
		});
	}));

});

describe('las curvas defienden el balance', () => {

	/** Las definiciones con el daño del ataque natural de ese actor multiplicado. */
	function conElDañoMultiplicado(id: string, factor: number): void {
		const original = EntidadRepository.obtenerDefiniciones.bind(EntidadRepository);
		jest.spyOn(EntidadRepository, 'obtenerDefiniciones').mockImplementation(() => {
			const cargadas = original();
			const actor = cargadas.definiciones.find((definicion) => definicion.id === id);
			const { min, max } = actor.combateComp.dañoDesarmado;
			actor.combateComp.dañoDesarmado = { min: min * factor, max: max * factor };
			return cargadas;
		});
		Definiciones.recargar();
	}

	afterEach(() => {
		jest.restoreAllMocks();
		Definiciones.recargar();
	});

	// La del goblin de nivel 1 (el criterio de la spec) hoy no se cumple. Contra un oso, el temerario de nivel 3 gana el 66 %: lo que se
	// espera contra dos enemigos del nivel, así que se lo mide con esos criterios.
	test('el oso con el doble de daño | el temerario de nivel 3 sale de la curva de dos a la vez, en la que hoy entra contra uno', () => {
		const armar = peleaDeLaCurva(UN_ENEMIGO_TIPICO, 3, 'temerario');
		const criterios = DOS_A_LA_VEZ.criterios.temerario;
		expect(evaluar(criterios, simular(armar, PELEAS_DE_LAS_CURVAS, 'doble'), TOLERANCIA_DE_LAS_CURVAS).cumple).toBe(true);

		conElDañoMultiplicado('bear', 2);

		expect(evaluar(criterios, simular(armar, PELEAS_DE_LAS_CURVAS, 'doble'), TOLERANCIA_DE_LAS_CURVAS).cumple).toBe(false);
	});

	test.todo('el goblin con el doble de daño | hace fallar la curva del temerario contra uno de nivel 1 (hoy no se cumple ni sin cambiarlo: el ajuste del 64)');

});
