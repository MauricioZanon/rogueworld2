import Entidad from '../../src/entidades/Entidad';
import { CARGA_MAXIMA } from '../../src/entidades/encumbrance';
import EntidadFactory from '../../src/entidades/EntidadFactory';
import { Tipo } from '../../src/entidades/Tipos';
import Mapa from '../../src/mapa/Mapa';
import { obtenerGlobal, obtenerLocal } from '../../src/mapa/Posicion';
import Tile from '../../src/mapa/Tile';
import { useStore } from '../../src/store/store';
import { EventManager } from '../../src/utils/event-manager/eventManager';
import RNG from '../../src/utils/RNG/RNG';
import { Tiempo } from '../../src/utils/tiempo/Tiempo';
import { calcularFOV } from '../../src/utils/FOV/FOV';
import PlayerViewController from '../../src/vistas/gamescreen/controllers/PlayerViewController';
import { seccionesDeLaAyuda } from '../../src/vistas/gamescreen/controllers/ayuda';
import { pesoCargado } from '../../src/entidades/inventario';
import { Stats } from '../../src/entidades/stats/stats';
import { conTodoIluminado } from '../luzDePrueba';
import { yaLoDescubrio } from '../sigiloDePrueba';

conTodoIluminado();

/** En `z = 1` todo es pared salvo lo que se excava. */
function tile(x: number, y: number): Tile {
	return Mapa.obtenerTile(obtenerLocal({ x, y, z: 1 }));
}

function excavarArea(x0: number, y0: number, x1: number, y1: number): void {
	for (let x = x0; x <= x1; x++) {
		for (let y = y0; y <= y1; y++) {
			tile(x, y).terreno = EntidadFactory.obtenerDefinicion('dirt_floor');
			tile(x, y).actor = null;
		}
	}
}

let jugador: Entidad;

/** Un `keydown` como lo da el navegador: el numpad se reconoce por `code` y el resto por `key`. */
function teclear(tecla: string, extra: Partial<KeyboardEvent> = {}): void {
	const numpad = /^Numpadd$/.test(tecla);
	const evento = { key: numpad ? tecla.slice(-1) : tecla, code: numpad ? tecla : '', ...extra };
	PlayerViewController.resolverKeyDown(evento as KeyboardEvent);
}

beforeEach(() => {
	RNG.setSemilla('clic');
	Mapa.reiniciar();
	excavarArea(0, 0, 6, 6);
	// Los clics, como las teclas, solo hacen algo en el turno del jugador (MOUSE-4): es el único en la cola.
	EventManager.reiniciar();
	jugador = EntidadFactory.crearEntidad('player');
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

	function presionar(tecla: string): void {
		teclear(tecla);
	}

	test('Espacio | no construye nada bajo el jugador ni escribe en la consola (B10)', () => {
		EventManager.reiniciar();
		EventManager.agregar(jugador);
		useStore.setState({ mensajesConsola: [] });
		const terreno = tile(1, 1).terreno;

		presionar(' ');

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
		goblin.aiComp.estados.idle = { actuar };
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

describe('cerrar puertas (c) (PUERTA-9)', () => {

	function presionar(tecla: string): void {
		teclear(tecla);
	}

	function abrirPuerta(x: number, y: number): void {
		tile(x, y).terreno = EntidadFactory.obtenerDefinicion('open_door');
	}

	beforeEach(() => {
		EventManager.reiniciar();
		EventManager.agregar(jugador);
		useStore.setState({ mensajesConsola: [], accionPendiente: null });
	});

	test('con una puerta abierta al lado | la cierra y consume el turno', () => {
		abrirPuerta(1, 0);
		const turno = jugador.aiComp.proximoTurno;

		presionar('c');

		expect(tile(1, 0).terreno.id).toBe('closed_door');
		expect(jugador.aiComp.proximoTurno).toBeGreaterThan(turno);
		expect(useStore.getState().accionPendiente).toBeNull();
	});

	test('con dos puertas abiertas al lado | pide la dirección y cierra la que se elige', () => {
		abrirPuerta(1, 0);
		abrirPuerta(0, 1);

		presionar('c');

		expect(useStore.getState().accionPendiente).not.toBeNull();
		expect(tile(1, 0).terreno.id).toBe('open_door');

		presionar('Numpad8');

		expect(tile(1, 0).terreno.id).toBe('closed_door');
		expect(tile(0, 1).terreno.id).toBe('open_door');
		expect(useStore.getState().accionPendiente).toBeNull();
	});

	test('pidiendo la dirección, Escape | cancela sin cerrar ni consumir el turno', () => {
		abrirPuerta(1, 0);
		abrirPuerta(0, 1);
		const turno = jugador.aiComp.proximoTurno;
		presionar('c');

		presionar('Escape');

		expect(useStore.getState().accionPendiente).toBeNull();
		expect(tile(1, 0).terreno.id).toBe('open_door');
		expect(jugador.aiComp.proximoTurno).toBe(turno);
	});

	test('pidiendo la dirección, una dirección sin puerta | no cierra nada ni consume el turno', () => {
		abrirPuerta(1, 0);
		abrirPuerta(0, 1);
		const turno = jugador.aiComp.proximoTurno;
		presionar('c');

		presionar('Numpad3');

		expect(tile(1, 0).terreno.id).toBe('open_door');
		expect(jugador.aiComp.proximoTurno).toBe(turno);
		expect(useStore.getState().accionPendiente).toBeNull();
	});

	test('sin puertas abiertas al lado | lo avisa en la consola y no consume el turno', () => {
		const turno = jugador.aiComp.proximoTurno;

		presionar('c');

		expect(useStore.getState().mensajesConsola).toHaveLength(1);
		expect(jugador.aiComp.proximoTurno).toBe(turno);
		expect(useStore.getState().accionPendiente).toBeNull();
	});

});

describe('mirar (look)', () => {

	function presionar(tecla: string, extra: Partial<KeyboardEvent> = {}): void {
		teclear(tecla, extra);
	}

	beforeEach(() => {
		EventManager.reiniciar();
		EventManager.agregar(jugador);
	});

	test('x | entra en el modo mirar con el cursor sobre el jugador, que se describe a sí mismo', () => {
		presionar('x');

		const { mirada } = useStore.getState();
		expect(mirada.posicion).toEqual(jugador.posicion);
		expect(mirada.descripcion[0]).toBe('You');
	});

	test('numpad mirando | mueve el cursor y describe el tile nuevo, sin mover al jugador ni gastar el turno', () => {
		const goblin = EntidadFactory.crearEntidad('goblin');
		EventManager.quitar(goblin);
		tile(3, 1).actor = yaLoDescubrio(goblin);
		calcularFOV(jugador);
		const posicion = { ...jugador.posicion };
		const turno = jugador.aiComp.proximoTurno;

		presionar('x');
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

		presionar('x');
		presionar('Numpad5');

		expect(jugador.aiComp.proximoTurno).toBe(turno);
		expect(useStore.getState().mirada).not.toBeNull();
	});

	test.each(['x', 'Escape'])('%s mirando | sale del modo mirar', (tecla) => {
		presionar('x');

		presionar(tecla);

		expect(useStore.getState().mirada).toBeNull();
	});

	test('después de salir | el numpad vuelve a mover al jugador', () => {
		presionar('x');
		presionar('Escape');

		presionar('Numpad6');

		expect(jugador.posicion).toEqual(tile(2, 1).posicion);
	});

	test('ctrl+x | no entra en el modo mirar (no le quita los atajos al navegador)', () => {
		presionar('x', { ctrlKey: true });

		expect(useStore.getState().mirada).toBeNull();
	});

	test('clic mirando | mueve el cursor a ese tile en vez de caminar hasta él', () => {
		presionar('x');

		PlayerViewController.resolverClick(tile(5, 4));

		expect(useStore.getState().mirada.posicion).toEqual(tile(5, 4).posicion);
		expect(jugador.movimientoComp.path ?? []).toEqual([]);
	});

	test('mirar un tile que nunca se vio | no revela lo que hay', () => {
		presionar('x');
		for (let i = 0; i < 12; i++) presionar('Numpad6');

		expect(useStore.getState().mirada.descripcion).toEqual(['You don\'t know what\'s there.']);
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
			tile(3, y).terreno = EntidadFactory.obtenerDefinicion('stone_wall');
		}
		const goblin = EntidadFactory.crearEntidad('goblin');
		tile(0, 6).actor = goblin;
		goblin.aiComp.estados.idle = { actuar: () => true };
		EventManager.reiniciar();
		EventManager.agregar(jugador);
		EventManager.agregar(goblin);

		PlayerViewController.resolverClick(tile(5, 1));
		avanzarHastaTerminarCamino();

		expect(jugador.posicion).toEqual(tile(5, 1).posicion);
		expect(tile(1, 1).actor).toBeNull();
	});

});

describe('items: recoger (g) (ITEM-9; el inventario y soltar, en ventanasDelJuego.test.tsx)', () => {

	function presionar(tecla: string): void {
		teclear(tecla);
	}

	beforeEach(() => {
		EventManager.reiniciar();
		EventManager.agregar(jugador);
		useStore.setState({ mensajesConsola: [], ventana: null, accionPendiente: null });
	});

	test('g con un item en el tile del jugador | lo recoge y consume el turno', () => {
		const daga = EntidadFactory.crearItem('rusty_dagger');
		tile(1, 1).agregarItem(daga);
		const turno = jugador.aiComp.proximoTurno;

		presionar('g');

		expect(jugador.inventarioComp.items).toContain(daga);
		expect(tile(1, 1).items).toEqual([]);
		expect(jugador.aiComp.proximoTurno).toBeGreaterThan(turno);
	});

	test('g sin items | lo avisa en la consola y no consume el turno', () => {
		const turno = jugador.aiComp.proximoTurno;

		presionar('g');

		expect(useStore.getState().mensajesConsola).toHaveLength(1);
		expect(jugador.aiComp.proximoTurno).toBe(turno);
	});

	test('g con un item demasiado pesado | lo avisa en la consola, no lo recoge y no consume el turno', () => {
		while (pesoCargado(jugador) + 3 <= CARGA_MAXIMA * Stats.valor(jugador, 'pesoMaximo')) {
			jugador.inventarioComp.items.push(EntidadFactory.crearItem('wooden_shield'));
		}
		const escudo = EntidadFactory.crearItem('wooden_shield');
		tile(1, 1).agregarItem(escudo);
		const turno = jugador.aiComp.proximoTurno;

		presionar('g');

		expect(tile(1, 1).items).toEqual([escudo]);
		expect(useStore.getState().mensajesConsola).toHaveLength(1);
		expect(jugador.aiComp.proximoTurno).toBe(turno);
	});

});

describe('las teclas explican por qué no se puede (ACC-8)', () => {

	function presionar(tecla: string, extra: Partial<KeyboardEvent> = {}): void {
		teclear(tecla, extra);
	}

	function ultimoMensaje(): string | undefined {
		return useStore.getState().mensajesConsola[0]?.getMensaje().map((parte) => parte.texto).join('');
	}

	beforeEach(() => {
		EventManager.reiniciar();
		EventManager.agregar(jugador);
		useStore.setState({ mensajesConsola: [], ventana: null, accionPendiente: null });
	});

	test.each([
		['<', 'There are no stairs going up here.'],
		['>', 'There are no stairs going down here.'],
	])('%s sin escalera | lo dice en la consola y no consume el turno', (tecla, mensaje) => {
		const turno = jugador.aiComp.proximoTurno;

		presionar(tecla);

		expect(ultimoMensaje()).toBe(mensaje);
		expect(jugador.aiComp.proximoTurno).toBe(turno);
	});

	test('g sin items | "No hay nada para recoger aquí."', () => {
		presionar('g');

		expect(ultimoMensaje()).toBe('There\'s nothing to pick up here.');
	});

	test('c con la única puerta abierta ocupada por un item | dice por qué no la cierra', () => {
		tile(1, 0).terreno = EntidadFactory.obtenerDefinicion('open_door');
		tile(1, 0).agregarItem(EntidadFactory.crearItem('bone'));
		calcularFOV(jugador);

		presionar('c');

		expect(ultimoMensaje()).toBe('There are things in the doorway.');
		expect(tile(1, 0).terreno.id).toBe('open_door');
	});

	test('moverse contra un neutral | dice que no es un enemigo y no consume el turno', () => {
		const aldeano = new Entidad('aldeano_prueba', Tipo.ACTOR);
		aldeano.nombreComp = { nombre: 'villager' };
		aldeano.renderComp = { simbolo: 'v', colorSimbolo: '#fff' };
		aldeano.faccion = 'villagers';
		aldeano.statsComp = { base: { STR: 5, DEX: 5, INT: 5, CUN: 5, WIS: 5, CON: 2 }, salud: { actual: 10, regeneracion: 0 } };
		tile(2, 1).actor = aldeano;
		calcularFOV(jugador);
		const turno = jugador.aiComp.proximoTurno;

		presionar('Numpad6');

		expect(ultimoMensaje()).toBe('The villager is in the way.');
		expect(jugador.aiComp.proximoTurno).toBe(turno);
		expect(aldeano.statsComp.salud.actual).toBe(10);
	});

	test('moverse contra una pared | sin mensaje', () => {
		presionar('Numpad7');

		expect(useStore.getState().mensajesConsola).toEqual([]);
	});

});

describe('teclas alternativas (TECLA-3, TECLA-4)', () => {

	beforeEach(() => {
		EventManager.reiniciar();
		EventManager.agregar(jugador);
		useStore.setState({ mensajesConsola: [], ventana: null, accionPendiente: null, mirada: null });
	});

	test.each(['ArrowDown', 'j', 'Numpad2'])('%s | mueve al jugador al sur', (tecla) => {
		teclear(tecla);

		expect(jugador.posicion).toEqual(tile(1, 2).posicion);
	});

	test('ctrl+j | no mueve al jugador', () => {
		teclear('j', { ctrlKey: true });

		expect(jugador.posicion).toEqual(tile(1, 1).posicion);
	});

	test.each(['<', ','])('%s sobre una escalera de subida | sube', (tecla) => {
		tile(1, 1).feature = EntidadFactory.obtenerDefinicion('upstairs');

		teclear(tecla);

		expect(jugador.posicion.cz).toBe(0);
	});

	test('< con cualquier code (teclado de EE. UU.: shift + coma) | sube', () => {
		tile(1, 1).feature = EntidadFactory.obtenerDefinicion('upstairs');

		teclear('<', { code: 'Comma', shiftKey: true });

		expect(jugador.posicion.cz).toBe(0);
	});

	test('s | espera', () => {
		const turno = jugador.aiComp.proximoTurno;

		teclear('s');

		expect(jugador.aiComp.proximoTurno).toBeGreaterThan(turno);
		expect(jugador.posicion).toEqual(tile(1, 1).posicion);
	});

	test('en el modo mirar, j | mueve el cursor al sur', () => {
		teclear('x');
		teclear('j');

		expect(useStore.getState().mirada.posicion).toEqual(tile(1, 2).posicion);
		expect(jugador.posicion).toEqual(tile(1, 1).posicion);
	});

	test('con una dirección pendiente, la flecha izquierda | cierra la puerta del oeste', () => {
		tile(0, 1).terreno = EntidadFactory.obtenerDefinicion('open_door');
		tile(1, 0).terreno = EntidadFactory.obtenerDefinicion('open_door');
		calcularFOV(jugador);

		teclear('c');
		teclear('ArrowLeft');

		expect(tile(0, 1).terreno.id).toBe('closed_door');
		expect(tile(1, 0).terreno.id).toBe('open_door');
	});

	test('? | abre la ayuda, que tiene la tecla de mirar', () => {
		teclear('?');

		expect(useStore.getState().ventana).toEqual({ tipo: 'ayuda' });
		const lineas = seccionesDeLaAyuda().flatMap((seccion) => seccion.lineas);
		expect(lineas).toContainEqual({ nombre: 'Look', teclas: ['x'] });
	});

	test('o | abre las opciones', () => {
		teclear('o');

		expect(useStore.getState().ventana).toEqual({ tipo: 'opciones' });
	});

});
