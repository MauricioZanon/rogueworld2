import Entidad from '../../../src/entidades/Entidad';
import EntidadFactory from '../../../src/entidades/EntidadFactory';
import Mapa from '../../../src/mapa/Mapa';
import { obtenerLocal } from '../../../src/mapa/Posicion';
import Tile from '../../../src/mapa/Tile';
import { calcularFOV } from '../../../src/utils/FOV/FOV';
import RNG from '../../../src/utils/RNG/RNG';
import { conTodoIluminado } from '../../luzDePrueba';

conTodoIluminado();

/** En `z = 1` todo es pared salvo lo que se excava. */
function tile(x: number, y: number): Tile {
	return Mapa.obtenerTile(obtenerLocal({ x, y, z: 1 }));
}

function excavarArea(x0: number, y0: number, x1: number, y1: number): void {
	for (let x = x0; x <= x1; x++) {
		for (let y = y0; y <= y1; y++) {
			tile(x, y).terreno = EntidadFactory.obtenerDefinicion('piso_tierra');
		}
	}
}

/** Mueve al jugador a otro tile y recalcula su FOV. */
function moverJugador(x: number, y: number): void {
	Mapa.obtenerTile(jugador.posicion).actor = null;
	tile(x, y).actor = jugador;
	calcularFOV(jugador);
}

let jugador: Entidad;

beforeEach(() => {
	RNG.setSemilla('memoria');
	Mapa.reiniciar();
	// Una habitación y, lejos (fuera del rango de visión), otra.
	excavarArea(0, 0, 6, 6);
	excavarArea(40, 40, 42, 42);
	jugador = EntidadFactory.crearEntidad('jugador');
	tile(2, 2).actor = jugador;
	calcularFOV(jugador);
});

describe('memoria de los tiles explorados', () => {

	test('después de calcular el FOV | cada tile visible queda en la memoria con su símbolo', () => {
		const { tilesVisibles, memoria } = jugador.visionComp;

		expect(tilesVisibles.size).toBeGreaterThan(0);
		tilesVisibles.forEach((visible) => {
			if (visible.actor) return;
			expect(memoria.get(visible)).toBe(visible.simbolo);
		});
	});

	test('tile con un actor | se recuerda el terreno, no el actor', () => {
		moverJugador(3, 3);

		expect(jugador.visionComp.memoria.get(tile(3, 3))).toBe('.');
	});

	test('tile con una escalera | se recuerda la escalera', () => {
		tile(4, 4).feature = EntidadFactory.obtenerDefinicion('escalera_bajada');
		calcularFOV(jugador);

		expect(jugador.visionComp.memoria.get(tile(4, 4))).toBe('>');
	});

	test('tile que nunca se vio | no está en la memoria', () => {
		expect(jugador.visionComp.memoria.has(tile(41, 41))).toBe(false);
	});

	test('el jugador se aleja | los tiles que dejó de ver siguen en la memoria', () => {
		moverJugador(41, 41);

		expect(jugador.visionComp.tilesVisibles.has(tile(5, 5))).toBe(false);
		expect(jugador.visionComp.memoria.get(tile(5, 5))).toBe('.');
		expect(jugador.visionComp.memoria.get(tile(42, 42))).toBe('.');
	});

	test('un tile recordado cambia mientras no se ve | se sigue recordando como era', () => {
		moverJugador(41, 41);

		tile(5, 5).terreno = EntidadFactory.obtenerDefinicion('pared_piedra');

		expect(jugador.visionComp.memoria.get(tile(5, 5))).toBe('.');
	});

	test('el jugador vuelve a ver un tile que cambió | la memoria se actualiza', () => {
		moverJugador(41, 41);
		tile(5, 5).terreno = EntidadFactory.obtenerDefinicion('pared_piedra');

		moverJugador(2, 2);

		expect(jugador.visionComp.memoria.get(tile(5, 5))).toBe('#');
	});

	test('dos jugadores | cada uno tiene su propia memoria', () => {
		const otro = EntidadFactory.crearEntidad('jugador');
		tile(41, 41).actor = otro;
		calcularFOV(otro);

		expect(otro.visionComp.memoria.has(tile(2, 2))).toBe(false);
		expect(jugador.visionComp.memoria.has(tile(41, 41))).toBe(false);
	});

});
