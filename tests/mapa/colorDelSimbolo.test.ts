import Definiciones from '../../src/entidades/Definiciones';
import Tile from '../../src/mapa/Tile';
import { atenuarSimbolo } from '../../src/utils/colores/colores';

function crearTile(terreno: string): Tile {
	const tile = new Tile({ cx: 0, cy: 0, cz: 0, tx: 1, ty: 1 });
	tile.terreno = Definiciones.obtener(terreno);
	return tile;
}

describe('color del símbolo de un tile', () => {

	test('atenuar | el color a mitad de camino del fondo, sin opacidad (la vista se la agrega)', () => {
		expect(atenuarSimbolo('#ffffff', '#000000ff')).toMatch(/^#(7f7f7f|808080)$/);
	});

	test('un piso | atenuado hacia su fondo', () => {
		const { colorSimbolo, colorFondo } = Definiciones.obtener('grass_floor').renderComp;

		expect(crearTile('grass_floor').colorSimbolo).toBe(atenuarSimbolo(colorSimbolo, colorFondo));
		expect(crearTile('grass_floor').colorSimbolo).not.toBe(colorSimbolo);
	});

	test.each(['stone_wall', 'tree', 'closed_door', 'shallow_water'])('%s, que no es un piso | su color pleno', (id) => {
		expect(crearTile(id).colorSimbolo).toBe(Definiciones.obtener(id).renderComp.colorSimbolo);
	});

	test('una feature sobre un piso | su color pleno, y al quitarla vuelve el del piso', () => {
		const tile = crearTile('grass_floor');
		const delPiso = tile.colorSimbolo;

		tile.feature = Definiciones.obtener('bush');
		expect(tile.colorSimbolo).toBe(Definiciones.obtener('bush').renderComp.colorSimbolo);

		tile.feature = null;
		expect(tile.colorSimbolo).toBe(delPiso);
	});

});
