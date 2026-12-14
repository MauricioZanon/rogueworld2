import Entidad from '../../../src/entidades/Entidad';
import EntidadFactory from '../../../src/entidades/EntidadFactory';
import { Tipo } from '../../../src/entidades/Tipos';
import Mapa from '../../../src/mapa/Mapa';
import { PosicionGlobal, obtenerLocal } from '../../../src/mapa/Posicion';
import Tile from '../../../src/mapa/Tile';
import { crearCueva, crearMundoInicial } from '../../../src/mapa/builder/WorldBuilder';
import { calcularFOV } from '../../../src/utils/FOV/FOV';
import RNG from '../../../src/utils/RNG/RNG';

function tile({ x, y, z }: PosicionGlobal): Tile {
	return Mapa.obtenerTile(obtenerLocal({ x, y, z }));
}

/**
 * Ubica un observador con ese rango en la posición y calcula su FOV. Es una entidad armada a mano: el rango de un
 * actor creado con `crearEntidad` viene de su definición y no se puede cambiar.
 */
function observarDesde(posicion: PosicionGlobal, rango: number): Entidad {
	const observador = new Entidad('observador', Tipo.ACTOR);
	observador.nombreComp = { nombre: 'observador' };
	observador.renderComp = { simbolo: '@', colorSimbolo: '#fff' };
	observador.visionComp = { rango };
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
	// El algoritmo es el del campo visual: lo que ve sin contar la luz (en la cueva, bajo tierra, está a oscuras).
	const visibles = new Set<Tile>(observador.visionComp.campoVisual);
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

/**
 * El mundo con el que se grabaron los snapshots: la cueva con la entrada en (0,0), como era `crearMundoInicial`
 * antes de mover la cueva y agregar el dungeon y la zona inicial. Así los snapshots siguen comparando contra el
 * algoritmo original sin tener que regenerarlos.
 * Los de la cueva se regeneraron con el flyweight de terrenos (especificación 6 de `formato-de-datos.md`): los
 * terrenos dejaron de consumir números aleatorios, y con la misma semilla la cueva sale distinta. El de la
 * superficie no depende del RNG y no cambió, lo que confirma que el FOV da lo mismo.
 */
beforeEach(() => {
	RNG.setSemilla('fov');
	Mapa.reiniciar();
	crearCueva({ cx: 0, cy: 0, cz: 0, tx: 0, ty: 0 });
});

describe('calcularFOV: las sombras del algoritmo original (REND-3), recortadas al círculo del alcance', () => {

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
		Mapa.reiniciar();
		const jugador = EntidadFactory.crearEntidad('jugador');
		crearMundoInicial(jugador);

		expect(jugador.posicion).toEqual(tile({ x: 12, y: 12, z: 0 }).posicion);
		expect(jugador.visionComp.tilesVisibles.has(tile({ x: 12, y: 12, z: 0 }))).toBe(true);
		expect(jugador.visionComp.tilesVisibles.size).toBeGreaterThan(1);
	});

});
