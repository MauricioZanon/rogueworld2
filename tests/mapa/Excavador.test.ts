import EntidadFactory from '../../src/entidades/EntidadFactory';
import { excavar } from '../../src/mapa/cueva/Excavador';
import Tile from '../../src/mapa/Tile';

describe('excavar', () => {

	test('una dirt_wall | la convierte en dirt_floor', () => {
		const tile = new Tile({ cx: 0, cy: 0, cz: 1, tx: 3, ty: 3 });
		tile.terreno = EntidadFactory.obtenerDefinicion('dirt_wall');

		excavar(tile);

		expect(tile.terreno.id).toBe('dirt_floor');
		expect(tile.terreno.flags.has('PISO')).toBe(true);
	});

	test('un piso, que no tiene pisoEquivalente | no cambia', () => {
		const tile = new Tile({ cx: 0, cy: 0, cz: 1, tx: 3, ty: 3 });
		const piso = EntidadFactory.obtenerDefinicion('dirt_floor');
		tile.terreno = piso;

		excavar(tile);

		expect(tile.terreno).toBe(piso);
	});

});
