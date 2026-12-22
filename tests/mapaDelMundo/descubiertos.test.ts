import Actor from '../../src/entidades/Actor';
import EntidadFactory from '../../src/entidades/EntidadFactory';
import { RADIO_DESCUBIERTO, descubrirAlrededor, estaDescubierto } from '../../src/entidades/mapaDelMundo/descubiertos';
import { motivoParaViajar } from '../../src/entidades/mapaDelMundo/viaje';
import { deserializar, serializar } from '../../src/entidades/serializacion';
import { biomaDelChunk } from '../../src/mapa/biomas/biomas';
import Mapa from '../../src/mapa/Mapa';
import { ChunkPos, obtenerLocal } from '../../src/mapa/Posicion';
import { EventManager } from '../../src/utils/event-manager/eventManager';
import { calcularFOV } from '../../src/utils/FOV/FOV';
import RNG from '../../src/utils/RNG/RNG';
import { celdaDelMapa, conocimientoDelMapa, describirChunk } from '../../src/vistas/gamescreen/controllers/controlMapa';
import { MemoriaDeTiles } from '../../src/entidades/vision/memoria';

/**
 * El mapa del mundo se descubre alrededor del jugador: los chunks de la superficie a `RADIO_DESCUBIERTO` (5) o menos del
 * suyo (en círculo, redondeado a medio chunk, como la luz), aunque no los vea.
 */

let jugador: Actor;

function ubicar(x: number, y: number, z = 0): void {
	Mapa.obtenerTile(obtenerLocal({ x, y, z })).actor = jugador;
}

function chunk(cx: number, cy: number, cz = 0): ChunkPos {
	return { cx, cy, cz };
}

beforeEach(() => {
	RNG.setSemilla('chunks descubiertos');
	Mapa.reiniciar();
	EventManager.reiniciar();
	jugador = EntidadFactory.crearEntidad('player');
	jugador.visionComp.memoria = new MemoriaDeTiles();
});

describe('descubrirAlrededor', () => {

	test(`en la superficie | descubre los chunks a ${ RADIO_DESCUBIERTO } o menos, en círculo`, () => {
		ubicar(12, 12);

		descubrirAlrededor(jugador);

		expect(RADIO_DESCUBIERTO).toBe(5);
		expect(estaDescubierto(jugador, chunk(0, 0))).toBe(true);
		expect(estaDescubierto(jugador, chunk(5, 0))).toBe(true);
		expect(estaDescubierto(jugador, chunk(0, -5))).toBe(true);
		expect(estaDescubierto(jugador, chunk(4, 3))).toBe(true);
		expect(estaDescubierto(jugador, chunk(6, 0))).toBe(false);
		expect(estaDescubierto(jugador, chunk(4, 4))).toBe(false);
		expect(estaDescubierto(jugador, chunk(5, 0, 1))).toBe(false);
	});

	test('no genera chunks', () => {
		ubicar(12, 12);

		descubrirAlrededor(jugador);

		expect(Mapa.existeChunk(chunk(5, 0))).toBe(false);
	});

	test('lo descubierto queda al irse', () => {
		ubicar(12, 12);
		descubrirAlrededor(jugador);

		ubicar((20 * 25) + 12, 12);
		descubrirAlrededor(jugador);

		expect(estaDescubierto(jugador, chunk(-5, 0))).toBe(true);
		expect(estaDescubierto(jugador, chunk(25, 0))).toBe(true);
	});

	test('bajo tierra | no descubre nada', () => {
		ubicar(12, 12, 1);

		descubrirAlrededor(jugador);

		expect(estaDescubierto(jugador, chunk(0, 0, 1))).toBe(false);
		expect(estaDescubierto(jugador, chunk(0, 0))).toBe(false);
	});

	test('calcularFOV del jugador | descubre; el de otro actor, no', () => {
		const otro = EntidadFactory.crearEntidad('goblin');
		Mapa.obtenerTile(obtenerLocal({ x: (40 * 25) + 12, y: 12, z: 0 })).actor = otro;
		ubicar(12, 12);

		calcularFOV(jugador);
		calcularFOV(otro);

		expect(estaDescubierto(jugador, chunk(4, 0))).toBe(true);
		expect(estaDescubierto(otro, chunk(40, 0))).toBe(false);
	});

	test('guardar y cargar | conserva los chunks descubiertos', () => {
		ubicar(12, 12);
		descubrirAlrededor(jugador);

		const cargado = deserializar(JSON.parse(JSON.stringify(serializar(jugador))));

		expect(estaDescubierto(cargado, chunk(5, 0))).toBe(true);
		expect(estaDescubierto(cargado, chunk(6, 0))).toBe(false);
	});

});

describe('en el mapa del mundo', () => {

	test('un chunk descubierto sin ver | con su bioma', () => {
		ubicar(12, 12);
		descubrirAlrededor(jugador);
		const conocimiento = conocimientoDelMapa(jugador);
		const { mapa, nombre } = biomaDelChunk(chunk(4, 0));

		expect(celdaDelMapa(jugador, conocimiento, { cx: 4, cy: 0 })).toMatchObject({ simbolo: mapa.simbolo, color: mapa.color });
		expect(describirChunk(jugador, conocimiento, { cx: 4, cy: 0 })[0].toLowerCase()).toBe(nombre.toLowerCase());
	});

	test('un chunk sin descubrir ni explorar | no se puede viajar', () => {
		ubicar(12, 12);
		descubrirAlrededor(jugador);

		expect(motivoParaViajar(jugador, chunk(7, 0))).toBe('You haven\'t been there.');
	});

	test('un chunk sin descubrir | en blanco', () => {
		ubicar(12, 12);
		descubrirAlrededor(jugador);
		const conocimiento = conocimientoDelMapa(jugador);

		expect(celdaDelMapa(jugador, conocimiento, { cx: 7, cy: 0 })).toEqual({ cx: 7, cy: 0, simbolo: ' ' });
		expect(describirChunk(jugador, conocimiento, { cx: 7, cy: 0 })[0]).toBe('Unexplored');
	});

});
