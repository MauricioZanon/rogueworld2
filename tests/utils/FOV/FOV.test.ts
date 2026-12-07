import Entidad from '../../../src/entidades/Entidad';
import EntidadFactory from '../../../src/entidades/EntidadFactory';
import Mapa from '../../../src/mapa/Mapa';
import { PosicionGlobal, obtenerLocal } from '../../../src/mapa/Posicion';
import Tile from '../../../src/mapa/Tile';
import { crearMundoInicial } from '../../../src/mapa/builder/WorldBuilder';
import { useStore } from '../../../src/store/store';
import { calcularFOV } from '../../../src/utils/FOV/FOV';
import RNG from '../../../src/utils/RNG/RNG';

function tile({ x, y, z }: PosicionGlobal): Tile {
	return Mapa.obtenerTile(obtenerLocal({ x, y, z }));
}

/** Ubica un observador con ese rango en la posición y calcula su FOV. */
function observarDesde(posicion: PosicionGlobal, rango: number): Entidad {
	const observador = EntidadFactory.crearEntidad('player');
	observador.visionComp.rango = rango;
	// Puede estar el jugador de `crearMundoInicial`: un tile no admite dos actores.
	tile(posicion).actor = null;
	tile(posicion).actor = observador;
	calcularFOV(observador);
	return observador;
}

/**
 * El FOV como una grilla de (2·rango+1)² alrededor del origen: `#` visible, `.` no visible.
 * Verifica además que no haya tiles visibles fuera de la grilla.
 */
function dibujarFOV(origen: PosicionGlobal, observador: Entidad): string {
	const { rango } = observador.visionComp;
	const visibles = new Set<Tile>(observador.visionComp.tilesVisibles);
	const filas: string[] = [];
	let cantidadVisibles = 0;
	for (let dy = -rango; dy <= rango; dy++) {
		let fila = '';
		for (let dx = -rango; dx <= rango; dx++) {
			const visible = visibles.has(tile({ x: origen.x + dx, y: origen.y + dy, z: origen.z }));
			if (visible) cantidadVisibles++;
			fila += visible ? '#' : '.';
		}
		filas.push(fila);
	}
	expect(cantidadVisibles).toBe(visibles.size);
	return '\n' + filas.join('\n') + '\n';
}

beforeEach(() => {
	RNG.setSemilla('fov');
	Mapa.reiniciar();
	useStore.getState().usarComoPlayer(EntidadFactory.crearEntidad('player'));
	crearMundoInicial();
});

describe('calcularFOV: mismo resultado que el algoritmo original (REND-3)', () => {

	test.each([
		['superficie, posición inicial del jugador, rango 19', { x: 12, y: 12, z: 0 }, 19],
		['cueva, rango 19', { x: 0, y: 0, z: 1 }, 19],
		['cueva, rango 9', { x: 0, y: 0, z: 1 }, 9],
	])('%s', (_descripcion, origen, rango) => {
		const observador = observarDesde(origen, rango);

		expect(dibujarFOV(origen, observador)).toMatchSnapshot();
	});

});

describe('estructura de los tiles visibles (REND-1)', () => {

	test('tilesVisibles es un Set e incluye el tile del observador', () => {
		const origen = { x: 12, y: 12, z: 0 };
		const observador = observarDesde(origen, 19);

		expect(observador.visionComp.tilesVisibles).toBeInstanceOf(Set);
		expect(observador.visionComp.tilesVisibles.has(tile(origen))).toBe(true);
	});

});

describe('FOV inicial', () => {

	test('después de crearMundoInicial | el FOV del jugador está calculado desde su posición', () => {
		const jugador = useStore.getState().player;

		expect(jugador.posicion).toEqual(tile({ x: 12, y: 12, z: 0 }).posicion);
		expect(jugador.visionComp.tilesVisibles.has(tile({ x: 12, y: 12, z: 0 }))).toBe(true);
		expect(jugador.visionComp.tilesVisibles.size).toBeGreaterThan(1);
	});

});
