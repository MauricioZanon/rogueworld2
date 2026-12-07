import Entidad from '../../src/entidades/Entidad';
import EntidadFactory from '../../src/entidades/EntidadFactory';
import Mapa from '../../src/mapa/Mapa';
import { obtenerGlobal, obtenerLocal } from '../../src/mapa/Posicion';
import Tile from '../../src/mapa/Tile';
import { useStore } from '../../src/store/store';
import { EventManager } from '../../src/utils/event-manager/eventManager';
import RNG from '../../src/utils/RNG/RNG';
import { Tiempo } from '../../src/utils/tiempo/Tiempo';
import { calcularFOV } from '../../src/utils/FOV/FOV';
import PlayerViewController from '../../src/vistas/gamescreen/controllers/PlayerViewController';

/** En `z = 1` todo es pared salvo lo que se excava. */
function tile(x: number, y: number): Tile {
	return Mapa.obtenerTile(obtenerLocal({ x, y, z: 1 }));
}

function excavarArea(x0: number, y0: number, x1: number, y1: number): void {
	for (let x = x0; x <= x1; x++) {
		for (let y = y0; y <= y1; y++) {
			tile(x, y).terreno = EntidadFactory.obtenerDefinicion('piso_tierra');
			tile(x, y).actor = null;
		}
	}
}

let jugador: Entidad;

beforeEach(() => {
	RNG.setSemilla('clic');
	Mapa.reiniciar();
	excavarArea(0, 0, 6, 6);
	jugador = EntidadFactory.crearEntidad('jugador');
	tile(1, 1).actor = jugador;
	useStore.getState().usarComoPlayer(jugador);
	useStore.setState({ mirada: null });
	// El jugador ve la habitación: solo puede ir a donde conoce.
	calcularFOV(jugador);
});

describe('clic en un tile (ASTAR-6)', () => {

	test('tile alcanzable | el camino empieza en un tile adyacente al jugador y termina en el destino', () => {
		PlayerViewController.resolverClick(tile(5, 4));

		const camino = jugador.movimientoComp.path;
		expect(camino).toHaveLength(4);
		const primerPaso = obtenerGlobal(camino[0].posicion);
		expect(Math.max(Math.abs(primerPaso.x - 1), Math.abs(primerPaso.y - 1))).toBe(1);
		expect(camino[camino.length - 1]).toBe(tile(5, 4));
	});

	test('pared | no asigna camino ni lanza error', () => {
		expect(() => PlayerViewController.resolverClick(tile(10, 10))).not.toThrow();
		expect(jugador.movimientoComp.path ?? []).toEqual([]);
	});

	test('tile sin camino posible | no asigna camino ni lanza error', () => {
		excavarArea(20, 20, 22, 22);

		expect(() => PlayerViewController.resolverClick(tile(21, 21))).not.toThrow();
		expect(jugador.movimientoComp.path ?? []).toEqual([]);
	});

});

describe('clic solo por tiles conocidos', () => {

	/** Un pasillo desde la habitación hacia el este, más largo que el rango de visión del jugador (19). */
	function excavarPasillo(): void {
		excavarArea(7, 1, 30, 1);
	}

	test('tile alcanzable que nunca se vio | no asigna camino', () => {
		excavarPasillo();
		calcularFOV(jugador);
		expect(jugador.visionComp.memoria.has(tile(28, 1))).toBe(false);

		PlayerViewController.resolverClick(tile(28, 1));

		expect(jugador.movimientoComp.path ?? []).toEqual([]);
	});

	test('el único camino pasa por tiles que no se vieron | no asigna camino', () => {
		for (let y = 0; y <= 6; y++) {
			jugador.visionComp.memoria.delete(tile(3, y));
		}

		PlayerViewController.resolverClick(tile(5, 1));

		expect(jugador.movimientoComp.path ?? []).toEqual([]);
	});

	test('tile recordado que ya no se ve | camina hasta él solo por tiles conocidos', () => {
		excavarPasillo();
		calcularFOV(jugador);
		tile(1, 1).actor = null;
		tile(25, 1).actor = jugador;
		calcularFOV(jugador);
		expect(jugador.visionComp.tilesVisibles.has(tile(1, 5))).toBe(false);

		PlayerViewController.resolverClick(tile(1, 5));

		const camino = jugador.movimientoComp.path;
		expect(camino[camino.length - 1]).toBe(tile(1, 5));
		camino.forEach((paso) => expect(jugador.visionComp.memoria.has(paso)).toBe(true));
	});

});

describe('teclado', () => {

	function presionar(code: string): void {
		PlayerViewController.resolverKeyDown({ code } as KeyboardEvent);
	}

	test('Espacio | no construye nada bajo el jugador ni escribe en la consola (B10)', () => {
		EventManager.reiniciar();
		EventManager.agregar(jugador);
		useStore.setState({ mensajesConsola: [] });
		const terreno = tile(1, 1).terreno;

		presionar('Space');

		expect(tile(1, 1).terreno).toBe(terreno);
		expect(useStore.getState().mensajesConsola).toEqual([]);
	});

	test('5 del numpad en el turno del jugador | no se mueve y pierde el turno', () => {
		EventManager.reiniciar();
		EventManager.agregar(jugador);
		const posicion = { ...jugador.posicion };
		const turno = jugador.aiComp.proximoTurno;

		presionar('Numpad5');

		expect(jugador.posicion).toEqual(posicion);
		expect(jugador.aiComp.proximoTurno).toBeGreaterThan(turno);
	});

	test('5 del numpad con un goblin antes en la cola | el goblin actúa y vuelve a tocarle al jugador', () => {
		const goblin = EntidadFactory.crearEntidad('goblin');
		tile(5, 5).actor = goblin;
		const actuar = jest.fn(() => true);
		goblin.aiComp.estados.idle = { actuar, enterState: jest.fn(), exitState: jest.fn() };
		EventManager.reiniciar();
		EventManager.agregar(jugador);
		EventManager.agregar(goblin);
		EventManager.avanzar();
		const accionesDelGoblin = actuar.mock.calls.length;

		presionar('Numpad5');
		EventManager.avanzar();

		expect(actuar.mock.calls.length).toBeGreaterThan(accionesDelGoblin);
		expect(EventManager.esTurnoDelJugador()).toBe(true);
	});

	test('5 del numpad y el siguiente frame | el reloj del juego avanza', () => {
		EventManager.reiniciar();
		EventManager.agregar(jugador);
		EventManager.avanzar();
		const hora = Tiempo.obtenerFecha();

		presionar('Numpad5');
		EventManager.avanzar();

		expect(Tiempo.obtenerFecha().isAfter(hora)).toBe(true);
	});

});

describe('mirar (look)', () => {

	function presionar(code: string, extra: Partial<KeyboardEvent> = {}): void {
		PlayerViewController.resolverKeyDown({ code, ...extra } as KeyboardEvent);
	}

	beforeEach(() => {
		EventManager.reiniciar();
		EventManager.agregar(jugador);
	});

	test('l | entra en el modo mirar con el cursor sobre el jugador, que se describe a sí mismo', () => {
		presionar('KeyL');

		const { mirada } = useStore.getState();
		expect(mirada.posicion).toEqual(jugador.posicion);
		expect(mirada.descripcion[0]).toBe('Tú');
	});

	test('numpad mirando | mueve el cursor y describe el tile nuevo, sin mover al jugador ni gastar el turno', () => {
		const goblin = EntidadFactory.crearEntidad('goblin');
		EventManager.quitar(goblin);
		tile(3, 1).actor = goblin;
		calcularFOV(jugador);
		const posicion = { ...jugador.posicion };
		const turno = jugador.aiComp.proximoTurno;

		presionar('KeyL');
		presionar('Numpad6');
		presionar('Numpad6');

		expect(useStore.getState().mirada.posicion).toEqual(tile(3, 1).posicion);
		expect(useStore.getState().mirada.descripcion[0]).toBe('Goblin');
		expect(jugador.posicion).toEqual(posicion);
		expect(jugador.aiComp.proximoTurno).toBe(turno);
		expect(EventManager.esTurnoDelJugador()).toBe(true);
	});

	test('5 del numpad mirando | no pasa el turno', () => {
		const turno = jugador.aiComp.proximoTurno;

		presionar('KeyL');
		presionar('Numpad5');

		expect(jugador.aiComp.proximoTurno).toBe(turno);
		expect(useStore.getState().mirada).not.toBeNull();
	});

	test.each(['KeyL', 'Escape'])('%s mirando | sale del modo mirar', (tecla) => {
		presionar('KeyL');

		presionar(tecla);

		expect(useStore.getState().mirada).toBeNull();
	});

	test('después de salir | el numpad vuelve a mover al jugador', () => {
		presionar('KeyL');
		presionar('Escape');

		presionar('Numpad6');

		expect(jugador.posicion).toEqual(tile(2, 1).posicion);
	});

	test('ctrl+l | no entra en el modo mirar (no le quita los atajos al navegador)', () => {
		presionar('KeyL', { ctrlKey: true });

		expect(useStore.getState().mirada).toBeNull();
	});

	test('clic mirando | mueve el cursor a ese tile en vez de caminar hasta él', () => {
		presionar('KeyL');

		PlayerViewController.resolverClick(tile(5, 4));

		expect(useStore.getState().mirada.posicion).toEqual(tile(5, 4).posicion);
		expect(jugador.movimientoComp.path ?? []).toEqual([]);
	});

	test('mirar un tile que nunca se vio | no revela lo que hay', () => {
		presionar('KeyL');
		for (let i = 0; i < 12; i++) presionar('Numpad6');

		expect(useStore.getState().mirada.descripcion).toEqual(['No sabes qué hay ahí.']);
	});

});

describe('clic y movimiento hasta el tile', () => {

	/** Simula los frames del game loop hasta que el jugador termina el camino (con un tope para no colgarse). */
	function avanzarHastaTerminarCamino(): number {
		let frames = 0;
		while (jugador.movimientoComp.path?.length && frames < 100) {
			EventManager.avanzar();
			frames++;
		}
		return frames;
	}

	test('clic en un tile alcanzable | el jugador camina hasta él, un paso por frame', () => {
		EventManager.reiniciar();
		EventManager.agregar(jugador);

		PlayerViewController.resolverClick(tile(5, 4));
		const frames = avanzarHastaTerminarCamino();

		expect(jugador.posicion).toEqual(tile(5, 4).posicion);
		expect(frames).toBe(4);
	});

	test('clic rodeando una pared, con goblins en la cola | el jugador llega por el camino libre', () => {
		for (let y = 0; y <= 5; y++) {
			tile(3, y).terreno = EntidadFactory.obtenerDefinicion('pared_piedra');
		}
		const goblin = EntidadFactory.crearEntidad('goblin');
		tile(0, 6).actor = goblin;
		goblin.aiComp.estados.idle = { actuar: () => true, enterState: jest.fn(), exitState: jest.fn() };
		EventManager.reiniciar();
		EventManager.agregar(jugador);
		EventManager.agregar(goblin);

		PlayerViewController.resolverClick(tile(5, 1));
		avanzarHastaTerminarCamino();

		expect(jugador.posicion).toEqual(tile(5, 1).posicion);
		expect(tile(1, 1).actor).toBeNull();
	});

});
