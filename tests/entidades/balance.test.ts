import Acciones from '../../src/entidades/acciones/Acciones';
import { MULTIPLICADOR_DE_CRITICO, rangoDeDaño, resolverAtaque } from '../../src/entidades/combate';
import EntidadFactory, { OpcionesDeActor } from '../../src/entidades/EntidadFactory';
import { eleccionDelPersonaje } from '../../src/entidades/creacion/creacion';
import { Efectos } from '../../src/entidades/efectos/Efectos';
import { Stats } from '../../src/entidades/stats/stats';
import Mapa from '../../src/mapa/Mapa';
import { IdEntidad } from '../../src/types/types';
import { EventManager } from '../../src/utils/event-manager/eventManager';
import { usarLuzNatural } from '../../src/utils/FOV/luz';
import RNG from '../../src/utils/RNG/RNG';
import { crearArena, crearJugador, ResumenDeSimulacion, simular } from '../balance/arena';

/**
 * El balance de los monstruos fuera de las curvas (spec `specs/archivo/09-combate-con-stats.md`, punto 4), con peleas de verdad en la arena de
 * `tests/balance/` (HBA-5 de `specs/archivo/48-herramientas-de-balance.md`): el `EventManager`, la IA de los monstruos y el jugador jugado
 * por el bot temerario. Los duelos con el perfil de cada nivel (BAL-2) son las curvas de `tests/balance/curvas*.test.ts` (64).
 */

const MONSTRUOS = ['goblin', 'skeleton', 'zombie'] as const;
const PELEAS = 100;

/** El jugador base: lo que lleva un desertor recién creado, sin repartir los atributos ni elegir traits. */
const BASE: OpcionesDeActor = { trasfondo: 'deserter' };

/** El jugador (el perfil de nivel 1 o, con opciones, el jugador base con ellas) contra esos enemigos a la vez, `PELEAS` veces. */
function simularContra(enemigos: readonly IdEntidad[], opciones?: OpcionesDeActor): ResumenDeSimulacion {
	const jugador = opciones ? (): ReturnType<typeof EntidadFactory.crearEntidad> => EntidadFactory.crearEntidad('player', { ...BASE, ...opciones }) : 1;
	return simular(() => crearArena({ jugador, enemigos }), PELEAS, `balance ${ enemigos.join(' ') } ${ JSON.stringify(opciones ?? {}) }`);
}

afterAll(() => {
	usarLuzNatural(null);
});

describe('ningún monstruo muere de un golpe al empezar (BAL-1)', () => {

	beforeEach(() => {
		EventManager.reiniciar();
	});

	test.each(MONSTRUOS)('%s | el golpe más fuerte del jugador base (un crítico) no lo mata', (id) => {
		const jugador = EntidadFactory.crearEntidad('player');
		const monstruo = EntidadFactory.crearEntidad(id);
		const golpeMaximo = (rangoDeDaño(jugador).max * MULTIPLICADOR_DE_CRITICO) - Stats.valor(monstruo, 'armadura');

		expect(golpeMaximo).toBeLessThan(Stats.valor(monstruo, 'saludMaxima'));
	});

	test.each([...MONSTRUOS, 'bandit'] as const)('%s | tampoco el del perfil de nivel 1', (id) => {
		const jugador = crearJugador(1);
		const monstruo = EntidadFactory.crearEntidad(id);

		expect((rangoDeDaño(jugador).max * MULTIPLICADOR_DE_CRITICO) - Stats.valor(monstruo, 'armadura')).toBeLessThan(Stats.valor(monstruo, 'saludMaxima'));
	});

});

describe('pelear contra varios (BAL-3), con el jugador base', () => {

	test('tres goblins a la vez | a veces lo matan', () => {
		expect(simularContra(['goblin', 'goblin', 'goblin'], {}).muertes).toBeGreaterThan(0);
	});

	test('tres goblins a la vez | pierde más vida que contra uno solo', () => {
		const uno = simularContra(['goblin'], {});
		const tres = simularContra(['goblin', 'goblin', 'goblin'], {});

		expect(tres.vidaPerdida.promedio).toBeGreaterThan(uno.vidaPerdida.promedio * 2);
	});

});

describe('los animales (FAI de specs/archivo/18-fauna-y-caza.md), con el jugador base', () => {

	test.each([['wolf', 0.5], ['boar', 0.25]] as const)('%s | el jugador gana el duelo al menos el %d de las veces', (id, minimo) => {
		const { victorias, vidaPerdida } = simularContra([id], {});

		expect(victorias).toBeGreaterThanOrEqual(minimo);
		expect(vidaPerdida.promedio).toBeGreaterThan(0);
	});

	test('tres lobos a la vez | el jugador gana menos de la mitad', () => {
		expect(simularContra(['wolf', 'wolf', 'wolf'], {}).victorias).toBeLessThan(0.5);
	});

	test('el oso | gana menos de la mitad de las veces', () => {
		expect(simularContra(['bear'], {}).victorias).toBeLessThan(0.5);
	});

	// Un ciervo que no puede huir mata rara vez (el 4 %) a quien lo ataca y sigue aunque le duela.
	test('el conejo y el ciervo | no son peligrosos: el jugador nunca muere, o casi nunca', () => {
		expect(simularContra(['rabbit'], {}).muertes).toBe(0);
		expect(simularContra(['deer'], {}).muertes).toBeLessThanOrEqual(0.1);
	});

});

describe('los animales de cueva (specs/archivo/47-variantes-de-locaciones.md, punto 6), con el jugador base', () => {

	test.each(['giant_bat', 'giant_rat', 'giant_spider'] as const)('%s | el jugador gana el duelo al menos el 90 %%, pero pierde algo de vida', (id) => {
		const { victorias, vidaPerdida } = simularContra([id], {});

		expect(victorias).toBeGreaterThanOrEqual(0.9);
		expect(vidaPerdida.promedio).toBeGreaterThan(0);
	});

	test('la araña | su golpe puede envenenar, y el antídoto lo cura', () => {
		RNG.setSemilla('araña');
		EventManager.reiniciar();
		const jugador = EntidadFactory.crearEntidad('player');
		const araña = EntidadFactory.crearEntidad('giant_spider');
		const efectos = Array.from({ length: 100 }, () => resolverAtaque(araña, jugador).efectos).flat();
		expect(new Set(efectos)).toEqual(new Set(['poisoned']));
		Efectos.aplicar(jugador, 'poisoned');
		expect(Efectos.tiene(jugador, 'poisoned')).toBe(true);

		const antidoto = EntidadFactory.crearItem('antidote');
		jugador.inventarioComp.items.push(antidoto);
		Mapa.obtenerTile({ cx: 0, cy: 0, cz: 0, tx: 12, ty: 12 }).actor = jugador;
		expect(Acciones.usar(jugador, antidoto)).toBe(true);

		expect(Efectos.tiene(jugador, 'poisoned')).toBe(false);
	});

});

describe('los bandidos (LOCN-5 de specs/archivo/30-locaciones-procedurales.md)', () => {

	test('el bandido | con el perfil de nivel 1, el jugador gana el duelo al menos el 90 %, pierde vida y le cuesta más que un goblin', () => {
		const bandido = simularContra(['bandit']);
		const goblin = simularContra(['goblin']);

		expect(bandido.victorias).toBeGreaterThanOrEqual(0.9);
		expect(bandido.vidaPerdida.promedio).toBeGreaterThan(goblin.vidaPerdida.promedio);
	});

	test('el bandido | no muere de un golpe del jugador base', () => {
		EventManager.reiniciar();
		const jugador = EntidadFactory.crearEntidad('player');
		const bandido = EntidadFactory.crearEntidad('bandit');

		expect((rangoDeDaño(jugador).max * MULTIPLICADOR_DE_CRITICO) - Stats.valor(bandido, 'armadura')).toBeLessThan(Stats.valor(bandido, 'saludMaxima'));
	});

});

describe('las razas (RAC-1 de specs/archivo/26-razas.md)', () => {

	const RAZAS = ['human', 'dwarf', 'elf', 'half_elf'];

	const DUELOS = RAZAS.flatMap((raza) => MONSTRUOS.map((monstruo) => [raza, monstruo, 0.75] as const));
	test.each(DUELOS)('%s contra %s | gana al menos el %d de las veces', (raza, id, minimo) => {
		expect(simularContra([id as IdEntidad], { raza }).victorias).toBeGreaterThanOrEqual(minimo);
	});

	test.each(RAZAS.filter((raza) => raza !== 'dwarf'))('%s contra tres goblins | a veces lo matan', (raza) => {
		expect(simularContra(['goblin', 'goblin', 'goblin'], { raza }).muertes).toBeGreaterThan(0);
	});

	test('dwarf contra tres goblins | casi nunca lo matan, pero pierde un cuarto de la vida o más', () => {
		expect(simularContra(['goblin', 'goblin', 'goblin'], { raza: 'dwarf' }).vidaPerdida.promedio).toBeGreaterThan(0.25);
	});

});

describe('los traits (TRC-1 de specs/archivo/27-traits.md)', () => {

	test.each([['goblin', 0.7], ['skeleton', 0.55], ['zombie', 0.7]] as const)('un humano frágil y torpe contra %s | gana al menos el %d de las veces', (id, minimo) => {
		expect(simularContra([id], { raza: 'human', traits: ['frail', 'clumsy'] }).victorias).toBeGreaterThanOrEqual(minimo);
	});

});

describe('los personajes armados (CRT-2 de specs/archivo/28-creacion-de-personaje.md)', () => {

	test.each(MONSTRUOS)('el soldado recomendado contra %s | gana al menos el 95 %%', (id) => {
		expect(simularContra([id], eleccionDelPersonaje('soldier', () => 0)).victorias).toBeGreaterThanOrEqual(0.95);
	});

});
