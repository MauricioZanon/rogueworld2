import EntidadFactory from '../../../src/entidades/EntidadFactory';
import { Stats } from '../../../src/entidades/stats/stats';
import Mapa from '../../../src/mapa/Mapa';
import { obtenerLocal } from '../../../src/mapa/Posicion';
import Tile from '../../../src/mapa/Tile';
import { alcanceDeLaVista, calcularFOV, veElTile } from '../../../src/utils/FOV/FOV';
import RNG from '../../../src/utils/RNG/RNG';
import { usarLuzNatural } from '../../../src/utils/FOV/luz';

function tile(x: number, y: number): Tile {
	return Mapa.obtenerTile(obtenerLocal({ x, y, z: 0 }));
}

beforeEach(() => {
	RNG.setSemilla('circulo');
	Mapa.reiniciar();
	usarLuzNatural(() => 1);
	for (let x = -30; x <= 30; x++) {
		for (let y = -30; y <= 30; y++) {
			tile(x, y).terreno = EntidadFactory.obtenerDefinicion('grass_floor');
		}
	}
});

afterEach(() => usarLuzNatural(null));

test('el campo visual es un círculo del radio del alcance, no un cuadrado', () => {
	const jugador = EntidadFactory.crearEntidad('player');
	tile(0, 0).actor = jugador;
	calcularFOV(jugador);
	const alcance = alcanceDeLaVista(jugador);
	const { campoVisual } = jugador.visionComp;
	const diagonal = Math.ceil(alcance * 0.75);

	expect(alcance).toBeGreaterThan(5);
	expect(campoVisual.has(tile(alcance, 0))).toBe(true);
	expect(campoVisual.has(tile(0, -alcance))).toBe(true);
	expect(campoVisual.has(tile(alcance, alcance))).toBe(false);
	expect(campoVisual.has(tile(-diagonal, diagonal))).toBe(false);
	campoVisual.forEach((visible) => {
		const { x, y } = { x: visible.posicion.cx * 25 + visible.posicion.tx, y: visible.posicion.cy * 25 + visible.posicion.ty };
		expect(Math.hypot(x, y)).toBeLessThanOrEqual(alcance + 0.5);
	});
});

test('un NPC tampoco ve la esquina del cuadrado de su alcance', () => {
	const goblin = EntidadFactory.crearEntidad('goblin');
	tile(0, 0).actor = goblin;
	const alcance = Stats.valor(goblin, 'rangoVision');

	expect(veElTile(goblin, tile(alcance, 0))).toBe(true);
	expect(veElTile(goblin, tile(alcance, alcance))).toBe(false);
});
