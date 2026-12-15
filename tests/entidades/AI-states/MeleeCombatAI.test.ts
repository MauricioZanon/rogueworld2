import MeleeCombatAI from '../../../src/entidades/AI-states/MeleeCombatAI';
import Acciones from '../../../src/entidades/acciones/Acciones';
import Entidad from '../../../src/entidades/Entidad';
import EntidadFactory from '../../../src/entidades/EntidadFactory';
import Mapa from '../../../src/mapa/Mapa';
import { PosicionLocal, obtenerGlobal, obtenerLocal } from '../../../src/mapa/Posicion';
import Tile from '../../../src/mapa/Tile';
import { EventManager } from '../../../src/utils/event-manager/eventManager';
import { calcularFOV } from '../../../src/utils/FOV/FOV';
import RNG from '../../../src/utils/RNG/RNG';
import { Stats } from '../../../src/entidades/stats/stats';
import { Eventos, EventosDeJuego } from '../../../src/utils/eventos/Eventos';
import { conTodoIluminado } from '../../luzDePrueba';
import { yaLoDescubrio } from '../../sigiloDePrueba';

conTodoIluminado();

/** En `z = 1` todo es pared salvo lo que se excava. */
function tile(x: number, y: number): Tile {
	return Mapa.obtenerTile(obtenerLocal({ x, y, z: 1 }));
}

function local(x: number, y: number): PosicionLocal {
	return obtenerLocal({ x, y, z: 1 });
}

function excavarArea(x0: number, y0: number, x1: number, y1: number): void {
	for (let x = x0; x <= x1; x++) {
		for (let y = y0; y <= y1; y++) {
			tile(x, y).terreno = EntidadFactory.obtenerDefinicion('piso_tierra');
			tile(x, y).actor = null;
		}
	}
}

function levantarPared(x: number, y0: number, y1: number): void {
	for (let y = y0; y <= y1; y++) {
		tile(x, y).terreno = EntidadFactory.obtenerDefinicion('pared_tierra');
	}
}

/** Distancia de Chebyshev: la cantidad de pasos, con diagonales. */
function distancia(a: Entidad, b: Entidad): number {
	const globalA = obtenerGlobal(a.posicion);
	const globalB = obtenerGlobal(b.posicion);
	return Math.max(Math.abs(globalA.x - globalB.x), Math.abs(globalA.y - globalB.y));
}

function goblinEn(x: number, y: number): Entidad {
	const goblin = EntidadFactory.crearEntidad('goblin');
	tile(x, y).actor = goblin;
	return goblin;
}

/** Un turno del goblin con su estado actual, como lo hace el `EventManager`. */
function turno(goblin: Entidad): boolean {
	const { estadoActual, estados } = goblin.aiComp;
	return estados[estadoActual].actuar(goblin);
}

let jugador: Entidad;

beforeEach(() => {
	RNG.setSemilla('melee combat');
	Mapa.reiniciar();
	EventManager.reiniciar();
	// Una sala de 21 × 7 con el jugador en (2, 3).
	excavarArea(0, 0, 20, 6);
	jugador = EntidadFactory.crearEntidad('jugador');
	tile(2, 3).actor = jugador;
});

/** El FOV del jugador, después de armar el mapa: el goblin lo ve si el jugador ve su tile. */
function verDesdeElJugador(): void {
	calcularFOV(jugador);
}

describe('ver al jugador', () => {

	test('el goblin | usa meleeCombat como estado de combate', () => {
		expect(goblinEn(10, 3).aiComp.estados.combat).toBeInstanceOf(MeleeCombatAI);
	});

	test('a la vista y dentro de su rango | pasa a combate y da un paso hacia el jugador en el mismo turno', () => {
		const goblin = yaLoDescubrio(goblinEn(7, 3));
		verDesdeElJugador();

		expect(turno(goblin)).toBe(true);

		expect(goblin.aiComp.estadoActual).toBe('combat');
		expect(distancia(goblin, jugador)).toBe(4);
	});

	test('fuera de su rango de visión (el jugador sí lo ve) | sigue en idle', () => {
		const goblin = goblinEn(14, 3);
		verDesdeElJugador();

		turno(goblin);

		expect(jugador.visionComp.tilesVisibles.has(tile(14, 3))).toBe(true);
		expect(goblin.aiComp.estadoActual).toBe('idle');
	});

	test('detrás de una pared | no lo ve y sigue en idle', () => {
		levantarPared(5, 0, 6);
		const goblin = goblinEn(7, 3);
		verDesdeElJugador();

		turno(goblin);

		expect(goblin.aiComp.estadoActual).toBe('idle');
	});

	test('sin jugador en la cola de turnos | sigue en idle', () => {
		const goblin = goblinEn(7, 3);
		verDesdeElJugador();
		EventManager.quitar(jugador);

		turno(goblin);

		expect(goblin.aiComp.estadoActual).toBe('idle');
	});

});

describe('combate', () => {

	test('adyacente al jugador | lo ataca y no se mueve', () => {
		const goblin = goblinEn(3, 3);
		goblin.aiComp.estadoActual = 'combat';
		verDesdeElJugador();

		Eventos.reiniciar();
		const ataques: EventosDeJuego['ataque'][] = [];
		Eventos.suscribir('ataque', (datos) => ataques.push(datos));

		expect(turno(goblin)).toBe(true);

		expect(ataques).toEqual([expect.objectContaining({ atacante: goblin, objetivo: jugador })]);
		expect(goblin.posicion).toEqual(local(3, 3));
	});

	test('otro goblin en el único camino | no lo ataca: espera, y consume el turno', () => {
		// Desde (5, 3), el primer paso hacia (2, 3) solo puede ser (4, 3).
		levantarPared(4, 0, 2);
		levantarPared(4, 4, 6);
		const bloqueado = goblinEn(5, 3);
		const enElMedio = goblinEn(4, 3);
		bloqueado.aiComp.estadoActual = 'combat';
		verDesdeElJugador();

		expect(turno(bloqueado)).toBe(true);

		expect(enElMedio.statsComp.salud.actual).toBe(Stats.valor(enElMedio, 'saludMaxima'));
		expect(bloqueado.posicion).toEqual(local(5, 3));
	});

	test('lo pierde de vista | va a la última posición donde lo vio, y al llegar pasa a searching', () => {
		levantarPared(5, 0, 6);
		const goblin = goblinEn(7, 3);
		goblin.aiComp.estadoActual = 'combat';
		goblin.aiComp.ultimaPosicionVista = local(9, 3);
		verDesdeElJugador();

		turno(goblin);
		turno(goblin);
		expect(goblin.posicion).toEqual(local(9, 3));
		expect(goblin.aiComp.estadoActual).toBe('combat');

		turno(goblin);
		expect(goblin.aiComp.estadoActual).toBe('searching');
		expect(goblin.aiComp.ultimaPosicionVista).toBeUndefined();
		expect(goblin.aiComp.busqueda?.centro).toEqual(local(9, 3));
	});

	test('en combate, ve al jugador | recuerda dónde lo vio', () => {
		const goblin = goblinEn(8, 3);
		goblin.aiComp.estadoActual = 'combat';
		verDesdeElJugador();

		turno(goblin);

		expect(goblin.aiComp.ultimaPosicionVista).toEqual(jugador.posicion);
	});

});

describe('con el EventManager', () => {

	test('un goblin a la vista | se acerca y ataca al jugador, que solo espera', () => {
		goblinEn(8, 3);
		verDesdeElJugador();

		for (let i = 0; i < 15; i++) {
			EventManager.avanzar();
			EventManager.accionDelJugador((actor) => Acciones.esperar(actor));
		}

		expect(jugador.statsComp.salud.actual).toBeLessThan(Stats.valor(jugador, 'saludMaxima'));
	});

	test('un goblin detrás de una pared | nunca ataca al jugador', () => {
		levantarPared(5, 0, 6);
		goblinEn(8, 3);
		verDesdeElJugador();

		for (let i = 0; i < 15; i++) {
			EventManager.avanzar();
			EventManager.accionDelJugador((actor) => Acciones.esperar(actor));
		}

		expect(jugador.statsComp.salud.actual).toBe(Stats.valor(jugador, 'saludMaxima'));
	});

});
