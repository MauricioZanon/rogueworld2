import Acciones from '../../src/entidades/acciones/Acciones';
import Actor from '../../src/entidades/Actor';
import { MULTIPLICADOR_DE_CRITICO, rangoDeDaño, resolverAtaque } from '../../src/entidades/combate';
import EntidadFactory, { OpcionesDeActor } from '../../src/entidades/EntidadFactory';
import { eleccionDelPersonaje } from '../../src/entidades/creacion/creacion';
import { Efectos } from '../../src/entidades/efectos/Efectos';
import { Stats } from '../../src/entidades/stats/stats';
import Mapa from '../../src/mapa/Mapa';
import { EventManager } from '../../src/utils/event-manager/eventManager';
import RNG from '../../src/utils/RNG/RNG';

/**
 * El balance de los monstruos (spec `specs/archivo/09-combate-con-stats.md`, punto 4): peleas simuladas con
 * `resolverAtaque`, sin mapa ni turnos (el jugador y los monstruos tienen la misma velocidad: se alternan, y el jugador
 * empieza).
 */

const MONSTRUOS = ['goblin', 'skeleton', 'zombie'] as const;
const PELEAS = 500;

type Resultado = { gano: boolean, vidaPerdida: number };

/** El jugador contra `enemigos` a la vez: ataca al primero que sigue vivo, y después lo atacan todos los vivos. */
function pelear(enemigos: Actor[], opciones: OpcionesDeActor = {}): Resultado {
	const jugador = EntidadFactory.crearEntidad('player', opciones);
	const vidaInicial = jugador.statsComp.salud.actual;
	const vivos = [...enemigos];
	while (vivos.length > 0 && jugador.statsComp.salud.actual > 0) {
		const objetivo = vivos[0];
		objetivo.statsComp.salud.actual -= resolverAtaque(jugador, objetivo).daño;
		if (objetivo.statsComp.salud.actual <= 0) vivos.shift();
		for (const enemigo of vivos) {
			jugador.statsComp.salud.actual -= resolverAtaque(enemigo, jugador).daño;
		}
	}
	return { gano: jugador.statsComp.salud.actual > 0, vidaPerdida: vidaInicial - Math.max(0, jugador.statsComp.salud.actual) };
}

function simular(crearEnemigos: () => Actor[], opciones: OpcionesDeActor = {}): { victorias: number, vidaPerdida: number } {
	RNG.setSemilla('balance');
	const resultados = Array.from({ length: PELEAS }, () => pelear(crearEnemigos(), opciones));
	return {
		victorias: resultados.filter(({ gano }) => gano).length / PELEAS,
		vidaPerdida: resultados.reduce((total, { vidaPerdida }) => total + vidaPerdida, 0) / PELEAS,
	};
}

beforeEach(() => {
	EventManager.reiniciar();
});

describe('ningún monstruo muere de un golpe al empezar (BAL-1)', () => {

	test.each(MONSTRUOS)('%s | el golpe más fuerte del jugador (un crítico) no lo mata', (id) => {
		const jugador = EntidadFactory.crearEntidad('player');
		const monstruo = EntidadFactory.crearEntidad(id);
		const golpeMaximo = (rangoDeDaño(jugador).max * MULTIPLICADOR_DE_CRITICO) - Stats.valor(monstruo, 'armadura');

		expect(golpeMaximo).toBeLessThan(Stats.valor(monstruo, 'saludMaxima'));
	});

});

describe('los duelos (BAL-2)', () => {

	test.each(MONSTRUOS)('%s | el jugador gana al menos el 95 %% y pierde vida', (id) => {
		const { victorias, vidaPerdida } = simular(() => [EntidadFactory.crearEntidad(id)]);

		expect(victorias).toBeGreaterThanOrEqual(0.95);
		expect(vidaPerdida).toBeGreaterThan(2);
	});

	test('el zombi | cuesta más vida que el goblin', () => {
		const goblin = simular(() => [EntidadFactory.crearEntidad('goblin')]);
		const zombi = simular(() => [EntidadFactory.crearEntidad('zombie')]);

		expect(zombi.vidaPerdida).toBeGreaterThan(goblin.vidaPerdida);
	});

});

describe('pelear contra varios (BAL-3)', () => {

	test('tres goblins a la vez | el jugador gana menos del 90 %', () => {
		const { victorias } = simular(() => MONSTRUOS.map(() => EntidadFactory.crearEntidad('goblin')));

		expect(victorias).toBeLessThan(0.9);
	});

	test('tres goblins a la vez | pierde más vida que contra uno solo', () => {
		const uno = simular(() => [EntidadFactory.crearEntidad('goblin')]);
		const tres = simular(() => MONSTRUOS.map(() => EntidadFactory.crearEntidad('goblin')));

		expect(tres.vidaPerdida).toBeGreaterThan(uno.vidaPerdida * 2);
	});

});

describe('los animales (FAI de specs/archivo/18-fauna-y-caza.md)', () => {

	test.each(['wolf', 'boar'] as const)('%s | el jugador gana el duelo al menos el 90 %%', (id) => {
		const { victorias, vidaPerdida } = simular(() => [EntidadFactory.crearEntidad(id)]);

		expect(victorias).toBeGreaterThanOrEqual(0.9);
		expect(vidaPerdida).toBeGreaterThan(2);
	});

	test('tres lobos a la vez | el jugador gana menos de la mitad', () => {
		const { victorias } = simular(() => [1, 2, 3].map(() => EntidadFactory.crearEntidad('wolf')));

		expect(victorias).toBeLessThan(0.5);
	});

	test('el oso | gana más de la mitad de las veces', () => {
		const { victorias } = simular(() => [EntidadFactory.crearEntidad('bear')]);

		expect(victorias).toBeLessThan(0.5);
	});

	test('el conejo y el ciervo | no son peligrosos: el jugador siempre gana', () => {
		expect(simular(() => [EntidadFactory.crearEntidad('rabbit')]).victorias).toBe(1);
		expect(simular(() => [EntidadFactory.crearEntidad('deer')]).victorias).toBe(1);
	});

});

describe('los animales de cueva (specs/archivo/47-variantes-de-locaciones.md, punto 6)', () => {

	test.each(['giant_bat', 'giant_rat', 'giant_spider'] as const)('%s | el jugador gana el duelo al menos el 90 %%, pero pierde algo de vida', (id) => {
		const { victorias, vidaPerdida } = simular(() => [EntidadFactory.crearEntidad(id)]);

		expect(victorias).toBeGreaterThanOrEqual(0.9);
		expect(vidaPerdida).toBeGreaterThan(0);
	});

	test('la araña | su golpe puede envenenar, y el antídoto lo cura', () => {
		RNG.setSemilla('araña');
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

	test('el bandido | el jugador gana el duelo al menos el 90 %, pierde vida y le cuesta más que un goblin', () => {
		const bandido = simular(() => [EntidadFactory.crearEntidad('bandit')]);
		const goblin = simular(() => [EntidadFactory.crearEntidad('goblin')]);

		expect(bandido.victorias).toBeGreaterThanOrEqual(0.9);
		expect(bandido.vidaPerdida).toBeGreaterThan(goblin.vidaPerdida);
	});

	test('el bandido | no muere de un golpe', () => {
		const jugador = EntidadFactory.crearEntidad('player');
		const bandido = EntidadFactory.crearEntidad('bandit');

		expect((rangoDeDaño(jugador).max * MULTIPLICADOR_DE_CRITICO) - Stats.valor(bandido, 'armadura')).toBeLessThan(Stats.valor(bandido, 'saludMaxima'));
	});

});

describe('las razas (RAC-1 de specs/archivo/26-razas.md)', () => {

	const RAZAS = ['human', 'dwarf', 'elf', 'half_elf'];

	test.each(RAZAS.flatMap((raza) => MONSTRUOS.map((monstruo) => [raza, monstruo])))('%s contra %s | gana al menos el 95 %%', (raza, id) => {
		const { victorias } = simular(() => [EntidadFactory.crearEntidad(id as typeof MONSTRUOS[number])], { raza });

		expect(victorias).toBeGreaterThanOrEqual(0.95);
	});

	test.each(RAZAS)('%s contra tres goblins | gana menos del 90 %%', (raza) => {
		const { victorias } = simular(() => MONSTRUOS.map(() => EntidadFactory.crearEntidad('goblin')), { raza });

		expect(victorias).toBeLessThan(0.9);
	});

});

describe('los traits (TRC-1 de specs/archivo/27-traits.md)', () => {

	test.each(MONSTRUOS)('un humano frágil y torpe contra %s | gana al menos el 80 %%', (id) => {
		const { victorias } = simular(() => [EntidadFactory.crearEntidad(id)], { raza: 'human', traits: ['frail', 'clumsy'] });

		expect(victorias).toBeGreaterThanOrEqual(0.8);
	});

});

describe('los personajes armados (CRT-2 de specs/archivo/28-creacion-de-personaje.md)', () => {

	test.each(MONSTRUOS)('el soldado recomendado contra %s | gana al menos el 95 %%', (id) => {
		const { victorias } = simular(() => [EntidadFactory.crearEntidad(id)], eleccionDelPersonaje('soldier', () => 0));

		expect(victorias).toBeGreaterThanOrEqual(0.95);
	});

});
