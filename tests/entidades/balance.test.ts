import Actor from '../../src/entidades/Actor';
import { MULTIPLICADOR_DE_CRITICO, rangoDeDaño, resolverAtaque } from '../../src/entidades/combate';
import EntidadFactory from '../../src/entidades/EntidadFactory';
import { Stats } from '../../src/entidades/stats/stats';
import { EventManager } from '../../src/utils/event-manager/eventManager';
import RNG from '../../src/utils/RNG/RNG';

/**
 * El balance de los monstruos (spec `specs/archivo/combate-con-stats.md`, punto 4): peleas simuladas con
 * `resolverAtaque`, sin mapa ni turnos (el jugador y los monstruos tienen la misma velocidad: se alternan, y el jugador
 * empieza).
 */

const MONSTRUOS = ['goblin', 'esqueleto', 'zombi'] as const;
const PELEAS = 500;

type Resultado = { gano: boolean, vidaPerdida: number };

/** El jugador contra `enemigos` a la vez: ataca al primero que sigue vivo, y después lo atacan todos los vivos. */
function pelear(enemigos: Actor[]): Resultado {
	const jugador = EntidadFactory.crearEntidad('jugador');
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

function simular(crearEnemigos: () => Actor[]): { victorias: number, vidaPerdida: number } {
	RNG.setSemilla('balance');
	const resultados = Array.from({ length: PELEAS }, () => pelear(crearEnemigos()));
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
		const jugador = EntidadFactory.crearEntidad('jugador');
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
		const zombi = simular(() => [EntidadFactory.crearEntidad('zombi')]);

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
