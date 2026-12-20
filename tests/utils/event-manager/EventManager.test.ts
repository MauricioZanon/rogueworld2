import { casiMuerto } from '../../cuerpoDePrueba';
import { dadosFijos } from '../../dadosFijos';
import AIState from '../../../src/entidades/AI-states/AIState';
import Acciones from '../../../src/entidades/acciones/Acciones';
import Entidad from '../../../src/entidades/Entidad';
import EntidadFactory from '../../../src/entidades/EntidadFactory';
import { NORTE } from '../../../src/mapa/Direcciones';
import Mapa from '../../../src/mapa/Mapa';
import { PosicionLocal, aplicarDireccion } from '../../../src/mapa/Posicion';
import { crearMundoInicial } from '../../../src/mapa/builder/WorldBuilder';
import { useStore } from '../../../src/store/store';
import { EventManager } from '../../../src/utils/event-manager/eventManager';
import RNG from '../../../src/utils/RNG/RNG';
import { Tiempo } from '../../../src/utils/tiempo/Tiempo';
import PlayerViewController from '../../../src/vistas/gamescreen/controllers/PlayerViewController';

/** Entidades de IA en el orden en que actuaron (solo las que usan un estado falso). */
const ordenDeActuacion: Entidad[] = [];

function estadoFalso(): AIState {
	return {
		actuar: jest.fn((entidad: Entidad) => {
			ordenDeActuacion.push(entidad);
			return true;
		}),
	};
}

/** Goblin que no se mueve: solo registra que actuó y consume el turno. */
function crearGoblinFalso(proximoTurno: number): Entidad {
	const goblin = EntidadFactory.crearEntidad('goblin');
	goblin.aiComp.estados.idle = estadoFalso();
	goblin.aiComp.proximoTurno = proximoTurno;
	return goblin;
}

function crearJugador(proximoTurno = 0): Entidad {
	const jugador = EntidadFactory.crearEntidad('player');
	jugador.aiComp.proximoTurno = proximoTurno;
	return jugador;
}

/** `crearEntidad` agrega las entidades a la cola al crearlas: se vacía y se arma en el orden dado. */
function armarCola(...entidades: Entidad[]): void {
	EventManager.reiniciar();
	entidades.forEach((entidad) => EventManager.agregar(entidad));
}

/** Deja el tile transitable y vacío. */
function prepararPiso(posicion: PosicionLocal): void {
	const tile = Mapa.obtenerTile(posicion);
	tile.terreno = EntidadFactory.obtenerDefinicion('dirt_floor');
	tile.feature = null;
	tile.actor = null;
}

function colocar(entidad: Entidad, posicion: PosicionLocal): void {
	prepararPiso(posicion);
	Mapa.obtenerTile(posicion).actor = entidad;
}

function vecesEnLaCola(entidad: Entidad): number {
	return EventManager.obtenerCola().filter((e) => e === entidad).length;
}

const POSICION: PosicionLocal = { cx: 0, cy: 0, cz: 0, tx: 12, ty: 20 };

beforeEach(() => {
	RNG.setSemilla('turnos');
	Mapa.reiniciar();
	EventManager.reiniciar();
	ordenDeActuacion.length = 0;
});

describe('orden de actuación (TURNO-1, TURNO-4)', () => {

	test('goblins con turno 0 y 500 y jugador con 1000 | actúan A, B y después espera al jugador', () => {
		const jugador = crearJugador(1000);
		const goblinB = crearGoblinFalso(500);
		const goblinA = crearGoblinFalso(0);
		armarCola(jugador, goblinB, goblinA);

		EventManager.avanzar();

		expect(ordenDeActuacion.slice(0, 2)).toEqual([goblinA, goblinB]);
		expect(ordenDeActuacion.filter((e) => e === goblinB)).toHaveLength(1);
		expect(EventManager.esTurnoDelJugador()).toBe(true);
		expect(EventManager.obtenerCola()[0]).toBe(jugador);
	});

	test('dos entidades con el mismo turno | actúa primero la que entró primero', () => {
		const primero = crearGoblinFalso(0);
		const segundo = crearGoblinFalso(0);
		const jugador = crearJugador(10);
		armarCola(jugador, primero, segundo);

		EventManager.avanzar();

		expect(ordenDeActuacion).toEqual([primero, segundo]);
	});

	test('jugador sin camino | el EventManager no avanza aunque se lo llame muchas veces', () => {
		const jugador = crearJugador(0);
		const goblin = crearGoblinFalso(500);
		armarCola(jugador, goblin);

		for (let i = 0; i < 10; i++) {
			EventManager.avanzar();
		}

		expect(ordenDeActuacion).toEqual([]);
		expect(jugador.aiComp.proximoTurno).toBe(0);
	});

});

describe('acciones que no consumen el turno (TURNO-2, TURNO-3)', () => {

	test('goblin rodeado de paredes | sigue en la cola después de 100 llamadas a avanzar()', () => {
		const goblin = EntidadFactory.crearEntidad('goblin');
		colocar(goblin, POSICION);
		Mapa.obtenerTilesAdyacentes(POSICION).forEach((tile) => {
			tile.terreno = EntidadFactory.obtenerDefinicion('stone_wall');
			tile.actor = null;
		});
		armarCola(goblin);

		for (let i = 0; i < 100; i++) {
			EventManager.avanzar();
		}

		expect(EventManager.obtenerCola()).toContain(goblin);
		expect(goblin.posicion).toEqual(POSICION);
		expect(goblin.aiComp.proximoTurno).toBeGreaterThan(0);
	});

	test('jugador con un camino bloqueado | se borra el camino, no pierde el turno y se espera su input', () => {
		const jugador = crearJugador(0);
		colocar(jugador, POSICION);
		const norte = aplicarDireccion(POSICION, NORTE);
		Mapa.obtenerTile(norte).terreno = EntidadFactory.obtenerDefinicion('stone_wall');
		jugador.movimientoComp.path = [Mapa.obtenerTile(norte)];
		armarCola(jugador);

		EventManager.avanzar();

		expect(jugador.movimientoComp.path).toEqual([]);
		expect(jugador.posicion).toEqual(POSICION);
		expect(jugador.aiComp.proximoTurno).toBe(0);
		expect(EventManager.esTurnoDelJugador()).toBe(true);
	});

	test('jugador con un camino libre | da un paso por cada llamada a avanzar()', () => {
		const jugador = crearJugador(0);
		colocar(jugador, POSICION);
		const paso1 = aplicarDireccion(POSICION, NORTE);
		const paso2 = aplicarDireccion(paso1, NORTE);
		prepararPiso(paso1);
		prepararPiso(paso2);
		jugador.movimientoComp.path = [Mapa.obtenerTile(paso1), Mapa.obtenerTile(paso2)];
		armarCola(jugador, crearGoblinFalso(500));

		EventManager.avanzar();
		expect(jugador.posicion).toEqual(paso1);

		EventManager.avanzar();
		expect(jugador.posicion).toEqual(paso2);
	});

});

describe('turno del jugador (TURNO-4, TURNO-5)', () => {

	test('jugador y 3 goblins | tras la acción del jugador actúan los goblins con turno anterior al suyo', () => {
		const jugador = crearJugador(0);
		const goblin1 = crearGoblinFalso(100);
		const goblin2 = crearGoblinFalso(600);
		const goblin3 = crearGoblinFalso(1500);
		armarCola(jugador, goblin1, goblin2, goblin3);

		EventManager.avanzar();
		expect(EventManager.esTurnoDelJugador()).toBe(true);
		expect(EventManager.accionDelJugador(() => true)).toBe(true);
		const turnoJugador = jugador.aiComp.proximoTurno;

		EventManager.avanzar();

		expect(ordenDeActuacion).toEqual(expect.arrayContaining([goblin1, goblin2]));
		expect(ordenDeActuacion).not.toContain(goblin3);
		expect(EventManager.esTurnoDelJugador()).toBe(true);
		const [primero, ...resto] = EventManager.obtenerCola();
		expect(primero).toBe(jugador);
		resto.forEach((entidad) => expect(entidad.aiComp.proximoTurno).toBeGreaterThanOrEqual(turnoJugador));
	});

	test('tecla de movimiento cuando no es el turno del jugador | no lo mueve', () => {
		const jugador = crearJugador(1000);
		colocar(jugador, POSICION);
		prepararPiso(aplicarDireccion(POSICION, NORTE));
		useStore.getState().usarComoPlayer(jugador);
		armarCola(jugador, crearGoblinFalso(0));

		PlayerViewController.resolverKeyDown({ code: 'Numpad8' } as KeyboardEvent);

		expect(jugador.posicion).toEqual(POSICION);
		expect(EventManager.accionDelJugador(() => true)).toBe(false);
	});

	test('tecla de movimiento en el turno del jugador | lo mueve', () => {
		const jugador = crearJugador(1000);
		colocar(jugador, POSICION);
		prepararPiso(aplicarDireccion(POSICION, NORTE));
		useStore.getState().usarComoPlayer(jugador);
		armarCola(jugador, crearGoblinFalso(0));

		EventManager.avanzar();
		PlayerViewController.resolverKeyDown({ code: 'Numpad8' } as KeyboardEvent);

		expect(jugador.posicion).toEqual(aplicarDireccion(POSICION, NORTE));
	});

	test('una acción que no consume el turno | el jugador sigue teniendo el turno', () => {
		const jugador = crearJugador(0);
		armarCola(jugador, crearGoblinFalso(500));
		EventManager.avanzar();

		expect(EventManager.accionDelJugador(() => false)).toBe(false);

		expect(jugador.aiComp.proximoTurno).toBe(0);
		expect(EventManager.esTurnoDelJugador()).toBe(true);
	});

});

describe('la cola (TURNO-6, TURNO-9)', () => {

	test('el jugador camina 10 pasos con el teclado | aparece exactamente una vez en la cola', () => {
		const jugador = crearJugador(0);
		colocar(jugador, POSICION);
		let posicion = POSICION;
		for (let i = 0; i < 10; i++) {
			posicion = aplicarDireccion(posicion, NORTE);
			prepararPiso(posicion);
		}
		armarCola(jugador, crearGoblinFalso(300), crearGoblinFalso(700));

		for (let i = 0; i < 10; i++) {
			EventManager.avanzar();
			expect(EventManager.accionDelJugador((j) => Acciones.bump(j, NORTE))).toBe(true);
		}

		expect(jugador.posicion).toEqual(posicion);
		expect(vecesEnLaCola(jugador)).toBe(1);
	});

	test('agregar dos veces la misma entidad | queda una sola vez', () => {
		const goblin = crearGoblinFalso(0);
		armarCola(goblin);

		EventManager.agregar(goblin);

		expect(vecesEnLaCola(goblin)).toBe(1);
	});

	test('goblin muerto | sale de la cola y no vuelve a actuar', () => {
		const jugador = crearJugador(0);
		const goblin = crearGoblinFalso(500);
		colocar(jugador, POSICION);
		const posicionGoblin = aplicarDireccion(POSICION, NORTE);
		colocar(goblin, posicionGoblin);
		casiMuerto(goblin);
		armarCola(jugador, goblin);

		EventManager.avanzar();
		const tileGoblin = Mapa.obtenerTile(posicionGoblin);
		expect(EventManager.accionDelJugador((j) => Acciones.atacar(j, tileGoblin, dadosFijos()))).toBe(true);
		EventManager.avanzar();

		expect(EventManager.obtenerCola()).not.toContain(goblin);
		expect(ordenDeActuacion).not.toContain(goblin);
	});

});

describe('muerte del jugador (B3)', () => {

	/** Jugador a punto de morir y un goblin al norte, listo para atacarlo. */
	function prepararJugadorAPuntoDeMorir(): { jugador: Entidad; goblin: Entidad } {
		const jugador = crearJugador(1000);
		const goblin = EntidadFactory.crearEntidad('goblin');
		colocar(jugador, POSICION);
		colocar(goblin, aplicarDireccion(POSICION, NORTE));
		casiMuerto(jugador);
		return { jugador, goblin };
	}

	test('un goblin mata al jugador | la partida termina', () => {
		const { jugador, goblin } = prepararJugadorAPuntoDeMorir();
		armarCola(jugador, goblin);

		Acciones.atacar(goblin, Mapa.obtenerTile(POSICION), dadosFijos({ tirada: 6 }));

		expect(EventManager.partidaTerminada()).toBe(true);
	});

	test('jugador muerto | avanzar no hace actuar a nadie ni mueve el reloj', () => {
		const { jugador } = prepararJugadorAPuntoDeMorir();
		const goblinA = crearGoblinFalso(0);
		const goblinB = crearGoblinFalso(0);
		armarCola(jugador, goblinA, goblinB);
		Acciones.morir(jugador);
		const hora = Tiempo.obtenerFecha();

		EventManager.avanzar();

		expect(ordenDeActuacion).toEqual([]);
		expect(Tiempo.obtenerFecha().isSame(hora)).toBe(true);
	});

	test('jugador muerto | ignora las acciones del jugador', () => {
		const { jugador } = prepararJugadorAPuntoDeMorir();
		armarCola(jugador);
		Acciones.morir(jugador);
		const accion = jest.fn(() => true);

		expect(EventManager.accionDelJugador(accion)).toBe(false);
		expect(accion).not.toHaveBeenCalled();
	});

	test('muere un goblin | la partida sigue', () => {
		const goblin = crearGoblinFalso(0);
		colocar(goblin, POSICION);
		armarCola(goblin);

		Acciones.morir(goblin);

		expect(EventManager.partidaTerminada()).toBe(false);
	});

	test('reiniciar después de morir | la partida vuelve a estar activa', () => {
		const { jugador } = prepararJugadorAPuntoDeMorir();
		armarCola(jugador);
		Acciones.morir(jugador);

		EventManager.reiniciar();

		expect(EventManager.partidaTerminada()).toBe(false);
	});

});

describe('tiempo del juego (TURNO-10)', () => {

	test('10 turnos del jugador con los NPC del mundo inicial (más de 20) | el reloj avanza unos 10 segundos', () => {
		const jugador = EntidadFactory.crearEntidad('player');
		useStore.getState().usarComoPlayer(jugador);
		crearMundoInicial(jugador);
		expect(EventManager.obtenerActores().length).toBeGreaterThan(21);
		const inicio = Tiempo.obtenerFecha();

		for (let i = 0; i < 10; i++) {
			EventManager.avanzar();
			expect(EventManager.accionDelJugador((j) => Acciones.esperar(j))).toBe(true);
		}
		EventManager.avanzar();

		const transcurrido = Tiempo.obtenerFecha().diff(inicio);
		expect(transcurrido).toBeGreaterThanOrEqual(8000);
		expect(transcurrido).toBeLessThanOrEqual(12000);
	});

});

describe('el número de turno del jugador (NTUR-1 de `specs/archivo/mejoras-de-interfaz.md`)', () => {

	test('empieza en 1 y, cuando le vuelve a tocar después de consumir el turno, es 2', () => {
		const jugador = crearJugador(0);
		const goblin = crearGoblinFalso(500);
		armarCola(jugador, goblin);
		EventManager.avanzar();
		expect(EventManager.turnoDelJugador()).toBe(1);

		EventManager.accionDelJugador(() => true);
		EventManager.avanzar();

		expect(EventManager.esTurnoDelJugador()).toBe(true);
		expect(EventManager.turnoDelJugador()).toBe(2);
	});

	test('lo que pasa durante la acción del jugador y durante las de los demás | tiene el mismo número', () => {
		const jugador = crearJugador(0);
		const goblin = crearGoblinFalso(500);
		const turnos: number[] = [];
		goblin.aiComp.estados.idle = {
			actuar: () => {
				turnos.push(EventManager.turnoDelJugador());
				return true;
			},
		};
		armarCola(jugador, goblin);
		EventManager.avanzar();

		EventManager.accionDelJugador(() => {
			turnos.push(EventManager.turnoDelJugador());
			return true;
		});
		turnos.push(EventManager.turnoDelJugador());
		EventManager.avanzar();

		expect(turnos.length).toBeGreaterThanOrEqual(3);
		expect(new Set(turnos)).toEqual(new Set([1]));
	});

	test('una acción que no consume el turno | no cambia el número', () => {
		armarCola(crearJugador(0), crearGoblinFalso(500));
		EventManager.avanzar();

		EventManager.accionDelJugador(() => false);
		EventManager.avanzar();

		expect(EventManager.turnoDelJugador()).toBe(1);
		EventManager.accionDelJugador(() => true);
		EventManager.avanzar();
		expect(EventManager.turnoDelJugador()).toBe(2);
	});

	test('reiniciar | lo vuelve a empezar', () => {
		armarCola(crearJugador(0), crearGoblinFalso(500));
		EventManager.avanzar();
		EventManager.accionDelJugador(() => true);
		EventManager.avanzar();

		armarCola(crearJugador(0));

		expect(EventManager.turnoDelJugador()).toBe(1);
	});

});
