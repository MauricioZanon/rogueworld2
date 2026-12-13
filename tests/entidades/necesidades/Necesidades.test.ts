import Actor from '../../../src/entidades/Actor';
import { Efectos } from '../../../src/entidades/efectos/Efectos';
import EntidadFactory from '../../../src/entidades/EntidadFactory';
import { Necesidades } from '../../../src/entidades/necesidades/Necesidades';
import { deserializar, serializar } from '../../../src/entidades/serializacion';
import { Stats } from '../../../src/entidades/stats/stats';
import Mapa from '../../../src/mapa/Mapa';
import { obtenerLocal } from '../../../src/mapa/Posicion';
import Tile from '../../../src/mapa/Tile';
import { EventManager } from '../../../src/utils/event-manager/eventManager';
import { Eventos, EventosDeJuego } from '../../../src/utils/eventos/Eventos';
import RNG from '../../../src/utils/RNG/RNG';

/** Las necesidades en el actor (spec `specs/archivo/necesidades.md`, punto 2). */

const MINUTO = 60_000;
const HORA = 60 * MINUTO;

function tile(x: number, y: number): Tile {
	return Mapa.obtenerTile(obtenerLocal({ x, y, z: 1 }));
}

let jugador: Actor;
let cambios: EventosDeJuego['necesidad'][];
let muertes: EventosDeJuego['muerte'][];

beforeEach(() => {
	RNG.setSemilla('necesidades');
	Mapa.reiniciar();
	EventManager.reiniciar();
	Eventos.reiniciar();
	cambios = [];
	muertes = [];
	Eventos.suscribir('necesidad', (datos) => cambios.push(datos));
	Eventos.suscribir('muerte', (datos) => muertes.push(datos));
	for (let x = 0; x <= 4; x++) {
		for (let y = 0; y <= 4; y++) {
			tile(x, y).terreno = EntidadFactory.obtenerDefinicion('piso_tierra');
			tile(x, y).actor = null;
		}
	}
	jugador = EntidadFactory.crearEntidad('jugador');
	tile(1, 1).actor = jugador;
});

const ids = (actor: Actor): string[] => Efectos.activos(actor).map(({ id }) => id);

describe('las carencias iniciales (NECA-1)', () => {

	test('el jugador | empieza con hambre 180, sed 120, cansancio 360 y sin frío ni calor', () => {
		expect(jugador.carencias).toEqual({ hambre: 180, sed: 120, cansancio: 360, frio: 0, calor: 0 });
		expect(Necesidades.carencia(jugador, 'hambre')).toBe(180);
	});

	test('un goblin | no tiene carencias', () => {
		const goblin = EntidadFactory.crearEntidad('goblin');

		expect(goblin.carencias).toBeUndefined();
		expect(Necesidades.carencia(goblin, 'hambre')).toBeUndefined();
	});

});

describe('crecer con el reloj y los umbrales (NECA-2, NECA-3)', () => {

	test('3 h de juego | el jugador tiene hambre, con su efecto y el evento', () => {
		Necesidades.avanzar(jugador, 3 * HORA);

		expect(Necesidades.carencia(jugador, 'hambre')).toBeCloseTo(360);
		expect(Efectos.tiene(jugador, 'hambriento')).toBe(true);
		const hambre = cambios.find(({ necesidad }) => necesidad.id === 'hambre');
		expect(hambre).toMatchObject({ actor: jugador, umbral: { efecto: 'hambriento' }, empeoro: true });
	});

	test('pasar a muy hambriento | quita el efecto anterior, aplica el nuevo y sus modificadores se ven', () => {
		const fuerza = Stats.valor(jugador, 'STR');
		jugador.carencias = { hambre: 1439, sed: 0, cansancio: 0 };
		Necesidades.avanzar(jugador, 0);
		expect(ids(jugador)).toEqual(['hambriento']);

		Necesidades.avanzar(jugador, 2 * MINUTO);

		expect(ids(jugador)).toEqual(['muy_hambriento']);
		expect(Stats.valor(jugador, 'STR')).toBe(fuerza - 1);
	});

	test('nada cruza un umbral | no emite nada', () => {
		Necesidades.avanzar(jugador, MINUTO);

		expect(cambios).toEqual([]);
		expect(Necesidades.carencia(jugador, 'sed')).toBeCloseTo(121);
	});

	test('el nivel | 0 sin umbral, y el número del umbral', () => {
		jugador.carencias = { hambre: 2000, sed: 0, cansancio: 960 };

		expect(Necesidades.nivel(jugador, 'hambre')).toBe(2);
		expect(Necesidades.nivel(jugador, 'sed')).toBe(0);
		expect(Necesidades.nivel(jugador, 'cansancio')).toBe(1);
	});

});

describe('el extremo mata (NECA-4)', () => {

	test('la sed a un minuto de la muerte | dos minutos más lo matan por deshidratación y sale de la cola', () => {
		jugador.carencias = { hambre: 0, sed: 2159, cansancio: 0 };

		Necesidades.avanzar(jugador, 2 * MINUTO);

		expect(muertes).toHaveLength(1);
		expect(muertes[0]).toMatchObject({ objetivo: jugador, causa: 'dehydration' });
		expect(tile(1, 1).actor).toBeNull();
		expect(EventManager.obtenerCola()).not.toContain(jugador);
		expect(EventManager.partidaTerminada()).toBe(true);
	});

	test('muriendo por el reloj del EventManager | no vuelve a la cola', () => {
		jugador.carencias = { hambre: 0, sed: 2159.99, cansancio: 0 };

		EventManager.accionDelJugador(() => true);

		expect(muertes).toHaveLength(1);
		expect(EventManager.obtenerCola()).not.toContain(jugador);
	});

});

describe('aliviar (NECA-5)', () => {

	test('aliviar la sed por debajo del primer umbral | quita su efecto y emite sin umbral', () => {
		jugador.carencias = { hambre: 0, sed: 300, cansancio: 0 };
		Necesidades.avanzar(jugador, 0);
		cambios = [];

		Necesidades.aliviar(jugador, 'sed', 200);

		expect(Necesidades.carencia(jugador, 'sed')).toBe(100);
		expect(Efectos.tiene(jugador, 'sediento')).toBe(false);
		expect(cambios).toEqual([expect.objectContaining({ umbral: null, empeoro: false })]);
	});

	test('aliviar más de lo que falta | queda en 0', () => {
		Necesidades.aliviar(jugador, 'hambre', 1000);

		expect(Necesidades.carencia(jugador, 'hambre')).toBe(0);
	});

	test('aliviar una necesidad que no tiene | no hace nada', () => {
		const goblin = EntidadFactory.crearEntidad('goblin');

		Necesidades.aliviar(goblin, 'hambre', 10);

		expect(goblin.carencias).toBeUndefined();
	});

});

describe('el EventManager las avanza (NECA-2)', () => {

	test('una acción del jugador | sube las carencias con su costo', () => {
		EventManager.agregar(jugador);
		const antes = Necesidades.carencia(jugador, 'hambre');

		EventManager.accionDelJugador(() => true);

		const minutos = jugador.aiComp.proximoTurno / MINUTO;
		expect(Necesidades.carencia(jugador, 'hambre')).toBeCloseTo(antes + minutos);
	});

	test('un actor que despierta de la simulación | se pone al día con Necesidades.avanzar', () => {
		const espia = jest.spyOn(Necesidades, 'avanzar');
		EventManager.reiniciar();
		const lejano = EntidadFactory.crearEntidad('goblin');
		Mapa.obtenerTile({ cx: 5, cy: 5, cz: 1, tx: 1, ty: 1 }).actor = lejano;
		EventManager.agregar(jugador);
		EventManager.actualizarCercania();
		expect(EventManager.estaDormido(lejano)).toBe(true);
		for (let i = 0; i < 5; i++) {
			EventManager.accionDelJugador(() => true);
			// Avanza el reloj hasta el turno del jugador.
			EventManager.avanzar();
		}
		espia.mockClear();

		// El jugador se acerca: el goblin despierta.
		tile(1, 1).actor = null;
		Mapa.obtenerTile({ cx: 5, cy: 5, cz: 1, tx: 3, ty: 3 }).actor = jugador;
		EventManager.actualizarCercania();

		expect(espia).toHaveBeenCalledWith(lejano, expect.any(Number));
		espia.mockRestore();
	});

});

describe('guardar y cargar (NECA-6)', () => {

	test('con hambre | conserva las carencias y el efecto sin duplicar modificadores', () => {
		jugador.carencias = { hambre: 1500, sed: 10, cansancio: 20 };
		Necesidades.avanzar(jugador, 0);
		const fuerza = Stats.valor(jugador, 'STR');

		const copia = deserializar(JSON.parse(JSON.stringify(serializar(jugador))));

		expect(copia.carencias).toEqual(jugador.carencias);
		expect(ids(copia)).toEqual(['muy_hambriento']);
		expect(Stats.valor(copia, 'STR')).toBe(fuerza);
		Necesidades.avanzar(copia, 0);
		expect(Stats.valor(copia, 'STR')).toBe(fuerza);
	});

	test('un jugador guardado sin carencias (una partida vieja) | empieza con las iniciales', () => {
		const datos = serializar(jugador);
		delete datos.carencias;

		expect(deserializar(datos).carencias).toEqual({ hambre: 180, sed: 120, cansancio: 360, frio: 0, calor: 0 });
	});

	test('una necesidad que ya no existe | error que la nombra', () => {
		const datos = serializar(jugador);
		datos.carencias = { ...datos.carencias, empacho: 3 };

		expect(() => deserializar(datos)).toThrow(/Necesidad desconocida: empacho/);
	});

});
