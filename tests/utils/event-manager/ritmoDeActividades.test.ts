import AIState from '../../../src/entidades/AI-states/AIState';
import { Actividades } from '../../../src/entidades/actividades/Actividades';
import Actor from '../../../src/entidades/Actor';
import Entidad from '../../../src/entidades/Entidad';
import EntidadFactory from '../../../src/entidades/EntidadFactory';
import Mapa from '../../../src/mapa/Mapa';
import { obtenerLocal } from '../../../src/mapa/Posicion';
import Tile from '../../../src/mapa/Tile';
import { useStore } from '../../../src/store/store';
import { EventManager } from '../../../src/utils/event-manager/eventManager';
import { Eventos } from '../../../src/utils/eventos/Eventos';
import { calcularFOV } from '../../../src/utils/FOV/FOV';
import { comenzarNuevaPartida } from '../../../src/utils/partida/nuevaPartida';
import RNG from '../../../src/utils/RNG/RNG';
import { Tiempo } from '../../../src/utils/tiempo/Tiempo';
import { conTodoIluminado } from '../../luzDePrueba';

conTodoIluminado();

const SEGUNDO = 1000;
const MINUTO = 60 * SEGUNDO;

/** En `z = 1` todo es pared salvo lo que se excava. */
function tile(x: number, y: number): Tile {
	return Mapa.obtenerTile(obtenerLocal({ x, y, z: 1 }));
}

/** Un actor que no está en el mapa: solo cuenta sus acciones (y hace lo que se le pida en la n-ésima). */
function crearOtro(proximoTurno: number, enLaAccion?: (n: number) => void): { actor: Entidad; acciones: () => number } {
	const actor = EntidadFactory.crearEntidad('goblin');
	let acciones = 0;
	const estado: AIState = {
		actuar: () => {
			acciones++;
			enLaAccion?.(acciones);
			return true;
		},
	};
	actor.aiComp.estados.idle = estado;
	actor.aiComp.proximoTurno = proximoTurno;
	return { actor, acciones: () => acciones };
}

let jugador: Actor;

beforeEach(() => {
	RNG.setSemilla('ritmo');
	Mapa.reiniciar();
	EventManager.reiniciar();
	// Estos tests miden las actividades de a un paso: los pasos grandes están en `pasosGrandes.test.ts`.
	EventManager.usarPasosGrandes(false);
	Eventos.reiniciar();
	for (let x = 0; x <= 8; x++) {
		for (let y = 0; y <= 4; y++) {
			tile(x, y).terreno = EntidadFactory.obtenerDefinicion('dirt_floor');
			tile(x, y).actor = null;
		}
	}
	jugador = EntidadFactory.crearEntidad('player');
	tile(1, 1).actor = jugador;
	calcularFOV(jugador);
	Actividades.empezar(jugador, 'descansar', { duracion: 10 * MINUTO });
});

afterEach(() => jest.restoreAllMocks());

describe('pasos por llamada (RIT-1 a RIT-3)', () => {

	test('5 pasos por llamada | el jugador da 5 pasos y los demás actúan entre ellos', () => {
		const otro = crearOtro(500);

		EventManager.avanzar({ pasosDeActividad: 5 });

		expect(jugador.actividad.transcurrido).toBeGreaterThanOrEqual(5 * 900);
		expect(jugador.actividad.transcurrido).toBeLessThanOrEqual(5 * 1100);
		expect(otro.acciones()).toBeGreaterThanOrEqual(4);
		expect(EventManager.esTurnoDelJugador()).toBe(true);
	});

	test('sin opciones | 20 pasos', () => {
		EventManager.avanzar();

		expect(jugador.actividad.transcurrido).toBeGreaterThanOrEqual(20 * 900);
		expect(jugador.actividad.transcurrido).toBeLessThanOrEqual(20 * 1100);
	});

	test('con el presupuesto de tiempo real agotado | da un solo paso', () => {
		let ahora = 0;
		jest.spyOn(performance, 'now').mockImplementation(() => ahora += 10);

		EventManager.avanzar({ pasosDeActividad: 20, presupuestoMs: 0 });

		expect(jugador.actividad.transcurrido).toBeGreaterThanOrEqual(900);
		expect(jugador.actividad.transcurrido).toBeLessThanOrEqual(1100);
	});

	test('30 actores más en la cola, 20 pasos | MAX_ACCIONES_POR_AVANZAR no los corta', () => {
		for (let i = 0; i < 30; i++) crearOtro(i * 10);

		EventManager.avanzar({ pasosDeActividad: 20 });

		expect(jugador.actividad.transcurrido).toBeGreaterThanOrEqual(20 * 900);
	});

	test('sin jugador en la cola | MAX_ACCIONES_POR_AVANZAR sigue cortando', () => {
		EventManager.quitar(jugador);
		const otro = crearOtro(0);

		EventManager.avanzar();

		expect(otro.acciones()).toBe(EventManager.MAX_ACCIONES_POR_AVANZAR);
	});

	test('un goblin aparece a la vista después del segundo paso | la llamada termina en el tercero, aunque quedaran pasos', () => {
		const goblin = EntidadFactory.crearEntidad('goblin');
		EventManager.quitar(goblin);
		const otro = crearOtro(500, (n) => {
			if (n === 2) tile(6, 3).actor = goblin;
		});

		EventManager.avanzar({ pasosDeActividad: 20 });

		expect(jugador.actividad.pausa).toBe(`you see a ${ goblin.nombreComp.nombre }`);
		expect(otro.acciones()).toBe(2);
		expect(jugador.actividad.transcurrido).toBeLessThanOrEqual(2 * 1100);
		expect(EventManager.esTurnoDelJugador()).toBe(true);
	});

});

describe('la velocidad no cambia el resultado (RIT-6)', () => {

	/** Una partida nueva con la misma semilla, 5 minutos de descanso con esos pasos por llamada, y cómo quedó el mundo. */
	function descansarConPasos(pasosDeActividad: number): { hora: string; posiciones: string[] } {
		RNG.setSemilla('misma semilla');
		comenzarNuevaPartida();
		const { player } = useStore.getState();
		Actividades.empezar(player, 'descansar', { duracion: 5 * MINUTO });
		for (let i = 0; i < 1000 && Actividades.enCurso(player); i++) {
			EventManager.avanzar({ pasosDeActividad });
		}
		const posiciones = EventManager.obtenerActores()
			.map((actor) => `${ (actor as Actor).idInstancia }: ${ JSON.stringify(actor.posicion) }`)
			.sort();
		return { hora: Tiempo.obtenerHora(), posiciones };
	}

	test('descansar 5 minutos con 1 paso por llamada y con 100 | el mundo queda igual', () => {
		const lento = descansarConPasos(1);
		const rapido = descansarConPasos(100);

		expect(rapido).toEqual(lento);
		expect(lento.hora).not.toBe('12:00:00');
	});

});
