import PlayerAI from '../../../src/entidades/AI-states/PlayerAI';
import Acciones from '../../../src/entidades/acciones/Acciones';
import Entidad from '../../../src/entidades/Entidad';
import EntidadFactory from '../../../src/entidades/EntidadFactory';
import { ESTE, NORTE, OESTE } from '../../../src/mapa/Direcciones';
import Mapa from '../../../src/mapa/Mapa';
import { PosicionLocal, obtenerGlobal, obtenerLocal } from '../../../src/mapa/Posicion';
import Tile from '../../../src/mapa/Tile';
import { EventManager } from '../../../src/utils/event-manager/eventManager';
import { calcularFOV } from '../../../src/utils/FOV/FOV';
import RNG from '../../../src/utils/RNG/RNG';
import { conTodoIluminado } from '../../luzDePrueba';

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

function x(entidad: Entidad): number {
	return obtenerGlobal(entidad.posicion).x;
}

function crearEn(id: 'goblin' | 'zombi' | 'jugador', x: number, y: number): Entidad {
	const actor = EntidadFactory.crearEntidad(id);
	tile(x, y).actor = actor;
	return actor;
}

/** Un turno con el estado actual, como lo hace el `EventManager`. */
function turno(actor: Entidad): boolean {
	const { estadoActual, estados } = actor.aiComp;
	return estados[estadoActual].actuar(actor);
}

const PUERTA = { x: 5, y: 3 };

function puerta(): Tile {
	return tile(PUERTA.x, PUERTA.y);
}

beforeEach(() => {
	RNG.setSemilla('puertas');
	Mapa.reiniciar();
	EventManager.reiniciar();
	// Una habitación (0..4, 0..6), una puerta cerrada en (5, 3) y un pasillo hacia el este (6..12, 3).
	excavarArea(0, 0, 4, 6);
	excavarArea(6, 3, 12, 3);
	puerta().terreno = EntidadFactory.obtenerDefinicion('puerta_cerrada');
});

describe('los datos de las puertas (PUERTA-1, PUERTA-3)', () => {

	test('la puerta cerrada es intransitable y opaca, y se abre en la abierta', () => {
		const cerrada = EntidadFactory.obtenerDefinicion('puerta_cerrada');

		expect(cerrada.flags.has('INTRANSITABLE')).toBe(true);
		expect(cerrada.flags.has('OPACO')).toBe(true);
		expect(cerrada.abrir).toBe('puerta_abierta');
	});

	test('la puerta abierta es transitable y transparente, y se cierra en la cerrada', () => {
		const abierta = EntidadFactory.obtenerDefinicion('puerta_abierta');

		expect(abierta.flags.has('INTRANSITABLE')).toBe(false);
		expect(abierta.flags.has('OPACO')).toBe(false);
		expect(abierta.cerrar).toBe('puerta_cerrada');
	});

	test('el jugador y los goblins abren puertas; los no muertos no (PUERTA-5)', () => {
		expect(EntidadFactory.crearEntidad('jugador').flags.has('ABRE_PUERTAS')).toBe(true);
		expect(EntidadFactory.crearEntidad('goblin').flags.has('ABRE_PUERTAS')).toBe(true);
		expect(EntidadFactory.crearEntidad('zombi').flags.has('ABRE_PUERTAS')).toBe(false);
		expect(EntidadFactory.crearEntidad('esqueleto').flags.has('ABRE_PUERTAS')).toBe(false);
	});

});

describe('abrir y cerrar (PUERTA-4, PUERTA-5)', () => {

	test('un goblin hace bump contra la puerta cerrada | la abre, no se mueve y consume el turno', () => {
		const goblin = crearEn('goblin', 6, 3);

		expect(Acciones.bump(goblin, OESTE)).toBe(true);

		expect(puerta().terreno.id).toBe('puerta_abierta');
		expect(x(goblin)).toBe(6);
	});

	test('un zombi hace bump contra la puerta cerrada | no la abre: la golpea (spec `specs/archivo/cerraduras-y-barreras.md`, IAB-3)', () => {
		const zombi = crearEn('zombi', 6, 3);
		// Un golpe que no la rompe: la chance es de un golpe en decenas.
		jest.spyOn(RNG, 'getRandom').mockReturnValueOnce(0.99);

		expect(Acciones.bump(zombi, OESTE)).toBe(true);

		expect(puerta().terreno.id).toBe('puerta_cerrada');
		expect(x(zombi)).toBe(6);
	});

	test('un zombi hace bump contra una pared de tierra | no la golpea: no consume el turno', () => {
		const zombi = crearEn('zombi', 6, 3);

		expect(Acciones.bump(zombi, NORTE)).toBe(false);
	});

	test('después de abrirla | el bump avanza a la puerta', () => {
		const goblin = crearEn('goblin', 6, 3);
		Acciones.bump(goblin, OESTE);

		expect(Acciones.bump(goblin, OESTE)).toBe(true);

		expect(x(goblin)).toBe(5);
	});

	test('abrir algo que no es una puerta cerrada | no consume el turno', () => {
		const goblin = crearEn('goblin', 6, 3);

		expect(Acciones.abrir(goblin, tile(7, 3))).toBe(false);
		expect(tile(7, 3).terreno.id).toBe('piso_tierra');
	});

	test('cerrar una puerta abierta | la cierra y consume el turno', () => {
		const goblin = crearEn('goblin', 6, 3);
		Acciones.abrir(goblin, puerta());

		expect(Acciones.cerrar(goblin, puerta())).toBe(true);

		expect(puerta().terreno.id).toBe('puerta_cerrada');
	});

	test('cerrar con un actor en la puerta | no la cierra y no consume el turno', () => {
		const goblin = crearEn('goblin', 6, 3);
		Acciones.abrir(goblin, puerta());
		crearEn('zombi', PUERTA.x, PUERTA.y);

		expect(Acciones.cerrar(goblin, puerta())).toBe(false);

		expect(puerta().terreno.id).toBe('puerta_abierta');
	});

	test('cerrar algo que no es una puerta abierta | no consume el turno', () => {
		const goblin = crearEn('goblin', 6, 3);

		expect(Acciones.cerrar(goblin, puerta())).toBe(false);
		expect(Acciones.cerrar(goblin, tile(7, 3))).toBe(false);
	});

});

describe('la vista del jugador (PUERTA-6)', () => {

	test('otro actor abre la puerta que ve el jugador | el jugador ve el pasillo sin moverse', () => {
		const jugador = crearEn('jugador', 2, 3);
		const goblin = crearEn('goblin', 6, 3);
		calcularFOV(jugador);
		expect(jugador.visionComp.tilesVisibles.has(tile(9, 3))).toBe(false);
		expect(jugador.visionComp.tilesVisibles.has(puerta())).toBe(true);

		Acciones.abrir(goblin, puerta());

		expect(jugador.visionComp.tilesVisibles.has(tile(9, 3))).toBe(true);
	});

	test('la cierra | deja de ver el pasillo y recuerda la puerta cerrada', () => {
		const jugador = crearEn('jugador', 2, 3);
		const goblin = crearEn('goblin', 6, 3);
		Acciones.abrir(goblin, puerta());
		calcularFOV(jugador);
		expect(jugador.visionComp.tilesVisibles.has(tile(9, 3))).toBe(true);

		Acciones.cerrar(goblin, puerta());

		expect(jugador.visionComp.tilesVisibles.has(tile(9, 3))).toBe(false);
		expect(jugador.visionComp.memoria.get(puerta())).toBe('+');
	});

});

describe('la IA y los caminos (PUERTA-7, PUERTA-8)', () => {

	test('un goblin en combate con el jugador detrás de la puerta | la abre y después avanza', () => {
		const jugador = crearEn('jugador', 2, 3);
		const goblin = crearEn('goblin', 6, 3);
		calcularFOV(jugador);
		goblin.aiComp.estadoActual = 'combat';
		goblin.aiComp.ultimaPosicionVista = { ...jugador.posicion };

		expect(turno(goblin)).toBe(true);
		expect(puerta().terreno.id).toBe('puerta_abierta');
		expect(x(goblin)).toBe(6);

		expect(turno(goblin)).toBe(true);
		expect(x(goblin)).toBe(5);
	});

	test('un zombi en combate con el jugador detrás de la puerta | no la abre', () => {
		const jugador = crearEn('jugador', 2, 3);
		const zombi = crearEn('zombi', 6, 3);
		calcularFOV(jugador);
		zombi.aiComp.estadoActual = 'combat';
		zombi.aiComp.ultimaPosicionVista = { ...jugador.posicion };

		turno(zombi);

		expect(puerta().terreno.id).toBe('puerta_cerrada');
		expect(x(zombi)).toBe(6);
	});

	test('el jugador sigue un camino que cruza una puerta cerrada | un turno la abre y el siguiente entra', () => {
		const jugador = crearEn('jugador', 4, 3);
		calcularFOV(jugador);
		jugador.movimientoComp.path = [puerta(), tile(6, 3)];
		const playerAI = new PlayerAI();

		expect(playerAI.actuar(jugador)).toBe(true);
		expect(puerta().terreno.id).toBe('puerta_abierta');
		expect(x(jugador)).toBe(4);
		expect(jugador.movimientoComp.path).toHaveLength(2);

		expect(playerAI.actuar(jugador)).toBe(true);
		expect(x(jugador)).toBe(5);
	});

	test('bump del jugador hacia el este desde la puerta abierta | avanza por el pasillo', () => {
		const jugador = crearEn('jugador', 4, 3);
		Acciones.bump(jugador, ESTE);
		Acciones.bump(jugador, ESTE);

		expect(Acciones.bump(jugador, ESTE)).toBe(true);

		expect(obtenerGlobal(jugador.posicion)).toEqual(obtenerGlobal(local(6, 3)));
	});

});
