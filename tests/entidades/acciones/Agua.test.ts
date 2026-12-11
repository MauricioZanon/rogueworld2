import Acciones from '../../../src/entidades/acciones/Acciones';
import Entidad from '../../../src/entidades/Entidad';
import EntidadFactory from '../../../src/entidades/EntidadFactory';
import { ESTE } from '../../../src/mapa/Direcciones';
import Mapa from '../../../src/mapa/Mapa';
import { obtenerGlobal, obtenerLocal } from '../../../src/mapa/Posicion';
import Tile from '../../../src/mapa/Tile';
import { IdEntidad } from '../../../src/types/types';
import { EventManager } from '../../../src/utils/event-manager/eventManager';
import { calcularFOV } from '../../../src/utils/FOV/FOV';
import { aStar } from '../../../src/utils/path-finding/AStar';
import RNG from '../../../src/utils/RNG/RNG';
import { Eventos, EventosDeJuego } from '../../../src/utils/eventos/Eventos';
import { conTodoIluminado } from '../../luzDePrueba';

conTodoIluminado();

const Z = 1;

/** En `z = 1` todo es pared salvo lo que se excava. */
function tile(x: number, y: number): Tile {
	return Mapa.obtenerTile(obtenerLocal({ x, y, z: Z }));
}

function terreno(x: number, y: number, id: IdEntidad): void {
	tile(x, y).terreno = EntidadFactory.obtenerDefinicion(id);
}

function excavarArea(x0: number, y0: number, x1: number, y1: number): void {
	for (let x = x0; x <= x1; x++) {
		for (let y = y0; y <= y1; y++) {
			terreno(x, y, 'piso_tierra');
			tile(x, y).actor = null;
		}
	}
}

let jugador: Entidad;

beforeEach(() => {
	RNG.setSemilla('agua');
	Mapa.reiniciar();
	EventManager.reiniciar();
	excavarArea(0, 0, 10, 10);
	jugador = EntidadFactory.crearEntidad('jugador');
	tile(1, 1).actor = jugador;
});

/** Cuánto se atrasa el próximo turno del jugador por la acción, ejecutada como input del jugador. */
function costoDe(accion: (jugador: Entidad) => boolean): number {
	const antes = jugador.aiComp.proximoTurno;
	EventManager.accionDelJugador(accion);
	return jugador.aiComp.proximoTurno - antes;
}

describe('los datos del agua (AGUA-2)', () => {

	test('el agua poco profunda es transitable y cuesta el doble', () => {
		const agua = EntidadFactory.obtenerDefinicion('agua_poco_profunda');

		expect(agua.flags.has('INTRANSITABLE')).toBe(false);
		expect(agua.costoMovimiento).toBe(2);
	});

	test('el agua profunda es intransitable pero no opaca', () => {
		const agua = EntidadFactory.obtenerDefinicion('agua_profunda');

		expect(agua.flags.has('INTRANSITABLE')).toBe(true);
		expect(agua.flags.has('OPACO')).toBe(false);
	});

});

describe('el costo de moverse (AGUA-3)', () => {

	test('avanzar a agua poco profunda | el próximo turno llega el doble de tarde que avanzando a tierra', () => {
		terreno(2, 1, 'agua_poco_profunda');
		RNG.setSemilla('mismo costo');
		const enAgua = costoDe((j) => Acciones.bump(j, ESTE));

		tile(2, 1).actor = null;
		tile(1, 1).actor = jugador;
		terreno(2, 1, 'piso_tierra');
		RNG.setSemilla('mismo costo');
		const enTierra = costoDe((j) => Acciones.bump(j, ESTE));

		expect(enAgua).toBe(2 * enTierra);
	});

	test('después de un paso en el agua, un paso en tierra | vuelve a costar lo normal', () => {
		terreno(2, 1, 'agua_poco_profunda');
		costoDe((j) => Acciones.bump(j, ESTE));

		const costo = costoDe((j) => Acciones.bump(j, ESTE));

		expect(costo).toBeGreaterThanOrEqual(900);
		expect(costo).toBeLessThanOrEqual(1100);
	});

	test('atacar desde el agua | cuesta lo normal', () => {
		terreno(2, 1, 'agua_poco_profunda');
		costoDe((j) => Acciones.bump(j, ESTE));
		const goblin = EntidadFactory.crearEntidad('goblin');
		tile(3, 1).actor = goblin;
		EventManager.quitar(goblin);
		const enemigo = { ...goblin.posicion };
		Eventos.reiniciar();
		const ataques: EventosDeJuego['ataque'][] = [];
		Eventos.suscribir('ataque', (datos) => ataques.push(datos));

		const costo = costoDe((j) => Acciones.bump(j, ESTE));

		expect(ataques).toEqual([expect.objectContaining({ objetivo: goblin })]);
		expect(goblin.posicion).toEqual(enemigo);
		expect(costo).toBeGreaterThanOrEqual(900);
		expect(costo).toBeLessThanOrEqual(1100);
	});

	test('el multiplicador vuelve a 1 al reprogramar', () => {
		terreno(2, 1, 'agua_poco_profunda');

		costoDe((j) => Acciones.bump(j, ESTE));

		expect(jugador.aiComp.multiplicadorDeCosto).toBe(1);
	});

});

describe('el agua profunda', () => {

	test('el jugador no puede entrar y no consume el turno', () => {
		terreno(2, 1, 'agua_profunda');

		expect(Acciones.bump(jugador, ESTE)).toBe(false);

		expect(obtenerGlobal(jugador.posicion).x).toBe(1);
	});

	test('el jugador ve a través de ella', () => {
		for (let y = 0; y <= 10; y++) terreno(3, y, 'agua_profunda');

		calcularFOV(jugador);

		expect(jugador.visionComp.tilesVisibles.has(tile(6, 1))).toBe(true);
	});

});

describe('A* con el costo del terreno (AGUA-4)', () => {

	test('un charco en línea recta que se puede rodear sin pasos extra | lo rodea', () => {
		terreno(5, 0, 'agua_poco_profunda');
		terreno(5, 1, 'agua_poco_profunda');

		const camino = aStar({ x: 1, y: 1, z: Z }, { x: 9, y: 1, z: Z });

		expect(camino).toHaveLength(8);
		camino.forEach((paso) => expect(tile(paso.x, paso.y).terreno.id).toBe('piso_tierra'));
	});

	test('un río con el vado muy lejos | lo cruza por el agua', () => {
		for (let y = 0; y <= 9; y++) terreno(5, y, 'agua_poco_profunda');

		const camino = aStar({ x: 1, y: 1, z: Z }, { x: 9, y: 1, z: Z });

		expect(camino).toHaveLength(8);
		expect(camino.some((paso) => tile(paso.x, paso.y).terreno.id === 'agua_poco_profunda')).toBe(true);
	});

	test('un río de agua profunda sin vado | no hay camino', () => {
		for (let y = 0; y <= 10; y++) terreno(5, y, 'agua_profunda');

		expect(aStar({ x: 1, y: 1, z: Z }, { x: 9, y: 1, z: Z })).toBeNull();
	});

});
