import PlayerAI from '../../../src/entidades/AI-states/PlayerAI';
import Entidad from '../../../src/entidades/Entidad';
import EntidadFactory from '../../../src/entidades/EntidadFactory';
import Mapa from '../../../src/mapa/Mapa';
import { PosicionGlobal, PosicionLocal, obtenerLocal } from '../../../src/mapa/Posicion';
import Tile from '../../../src/mapa/Tile';
import RNG from '../../../src/utils/RNG/RNG';

/** En `z = 1` todo es pared salvo lo que se excava. */
function tile(x: number, y: number): Tile {
	return Mapa.obtenerTile(obtenerLocal({ x, y, z: 1 }));
}

function excavarArea(x0: number, y0: number, x1: number, y1: number): void {
	for (let x = x0; x <= x1; x++) {
		for (let y = y0; y <= y1; y++) {
			tile(x, y).terreno = EntidadFactory.crearEntidad('dirt floor');
			tile(x, y).actor = null;
		}
	}
}

function local({ x, y }: Omit<PosicionGlobal, 'z'>): PosicionLocal {
	return obtenerLocal({ x, y, z: 1 });
}

let jugador: Entidad;
const playerAI = new PlayerAI();

beforeEach(() => {
	RNG.setSemilla('player ai');
	Mapa.reiniciar();
	excavarArea(0, 0, 6, 6);
	jugador = EntidadFactory.crearEntidad('player');
	tile(2, 2).actor = jugador;
});

describe('PlayerAI siguiendo un camino (ASTAR-7)', () => {

	test('siguiente paso libre | da el paso y consume el turno', () => {
		jugador.movimientoComp.path = [tile(3, 2), tile(4, 2)];

		expect(playerAI.actuar(jugador)).toBe(true);

		expect(jugador.posicion).toEqual(local({ x: 3, y: 2 }));
		expect(jugador.movimientoComp.path).toEqual([tile(4, 2)]);
	});

	test('siguiente paso ocupado por un goblin | no lo ataca, descarta el camino y no consume el turno', () => {
		const goblin = EntidadFactory.crearEntidad('goblin');
		tile(3, 2).actor = goblin;
		jugador.movimientoComp.path = [tile(3, 2), tile(4, 2)];

		expect(playerAI.actuar(jugador)).toBe(false);

		expect(goblin.statsComp.salud.actual).toBe(goblin.statsComp.salud.max);
		expect(jugador.posicion).toEqual(local({ x: 2, y: 2 }));
		expect(jugador.movimientoComp.path).toEqual([]);
	});

	test('siguiente paso intransitable | descarta el camino y no consume el turno', () => {
		tile(3, 2).terreno = EntidadFactory.crearEntidad('stone wall');
		jugador.movimientoComp.path = [tile(3, 2)];

		expect(playerAI.actuar(jugador)).toBe(false);

		expect(jugador.posicion).toEqual(local({ x: 2, y: 2 }));
		expect(jugador.movimientoComp.path).toEqual([]);
	});

	test('siguiente paso no adyacente | descarta el camino y no consume el turno', () => {
		jugador.movimientoComp.path = [tile(5, 5)];

		expect(playerAI.actuar(jugador)).toBe(false);

		expect(jugador.posicion).toEqual(local({ x: 2, y: 2 }));
		expect(jugador.movimientoComp.path).toEqual([]);
	});

	test('camino que solo contiene el propio tile | espera (consume el turno sin moverse)', () => {
		jugador.movimientoComp.path = [tile(2, 2)];

		expect(playerAI.actuar(jugador)).toBe(true);

		expect(jugador.posicion).toEqual(local({ x: 2, y: 2 }));
	});

});
