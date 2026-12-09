import { VisionComp } from '../../src/entidades/componentes/VisionComp';
import Entidad from '../../src/entidades/Entidad';
import { Stats } from '../../src/entidades/stats/stats';
import EntidadFactory from '../../src/entidades/EntidadFactory';
import Tile from '../../src/mapa/Tile';
import { describirTile } from '../../src/vistas/gamescreen/utils/describirTile';

function nuevoTile(tx: number): Tile {
	const tile = new Tile({ cx: 0, cy: 0, cz: 1, tx, ty: 0 });
	tile.terreno = EntidadFactory.obtenerDefinicion('piso_tierra');
	return tile;
}

function verTodo(...tiles: Tile[]): VisionComp {
	return { rango: 9, tilesVisibles: new Set(tiles), memoria: new Map(tiles.map((tile) => [tile, tile.simbolo])) };
}

describe('describirTile (look)', () => {

	test('tile visible con solo terreno | nombra el terreno', () => {
		const tile = nuevoTile(1);

		expect(describirTile(tile, verTodo(tile))).toEqual(['Dirt floor']);
	});

	test('tile visible con actor y feature | nombra el actor, la feature y el terreno, en ese orden', () => {
		const tile = nuevoTile(1);
		tile.feature = EntidadFactory.obtenerDefinicion('tumba');
		tile.actor = EntidadFactory.crearEntidad('goblin');

		expect(describirTile(tile, verTodo(tile))).toEqual(['Goblin', 'Lleva: rusty dagger', 'Grave', 'Dirt floor']);
	});

	test('actor herido | lo indica según la salud que le queda', () => {
		const tile = nuevoTile(1);
		const goblin: Entidad = EntidadFactory.crearEntidad('goblin');
		tile.actor = goblin;
		const salud = goblin.statsComp.salud;

		const maxima = Stats.valor(goblin, 'saludMaxima');
		salud.actual = maxima - 1;
		expect(describirTile(tile, verTodo(tile))[0]).toBe('Goblin (herido)');

		salud.actual = Math.floor(maxima / 4);
		expect(describirTile(tile, verTodo(tile))[0]).toBe('Goblin (malherido)');
	});

	test('el tile del jugador | se describe como "Tú"', () => {
		const tile = nuevoTile(1);
		const jugador = EntidadFactory.crearEntidad('jugador');
		tile.actor = jugador;

		expect(describirTile(tile, verTodo(tile), jugador)).toEqual(['Tú', 'Dirt floor']);
	});

	test('un goblin a la vista, con el jugador | agrega qué tan peligroso parece (PEL-2)', () => {
		const tile = nuevoTile(1);
		const jugador = EntidadFactory.crearEntidad('jugador');
		nuevoTile(2).actor = jugador;
		tile.actor = EntidadFactory.crearEntidad('goblin');

		expect(describirTile(tile, verTodo(tile), jugador)).toEqual(['Goblin', 'Lleva: rusty dagger', 'Parece más débil que tú', 'Dirt floor']);
	});

	test('un goblin con el jugador malherido | parece más fuerte', () => {
		const tile = nuevoTile(1);
		const jugador = EntidadFactory.crearEntidad('jugador');
		jugador.statsComp.salud.actual = 3;
		tile.actor = EntidadFactory.crearEntidad('goblin');

		expect(describirTile(tile, verTodo(tile), jugador)[2]).toMatch(/^Parece (más fuerte que tú|mortal)$/);
	});

	test('el tile del jugador | no dice qué tan peligroso parece', () => {
		const tile = nuevoTile(1);
		const jugador = EntidadFactory.crearEntidad('jugador');
		tile.actor = jugador;

		expect(describirTile(tile, verTodo(tile), jugador).some((linea) => linea.startsWith('Parece'))).toBe(false);
	});

	test('tile recordado que ya no se ve | no muestra lo que hay ahora, solo lo que se recuerda', () => {
		const tile = nuevoTile(1);
		const vision = verTodo(tile);
		vision.tilesVisibles = new Set();
		tile.actor = EntidadFactory.crearEntidad('goblin');

		const descripcion = describirTile(tile, vision);

		expect(descripcion.join(' ')).not.toMatch(/goblin/i);
		expect(descripcion).toEqual(['No lo ves desde aquí.', 'Lo recuerdas así: .']);
	});

	test('tile visible con items | los nombra después del actor, de arriba hacia abajo (ITEM-10)', () => {
		const tile = nuevoTile(1);
		tile.agregarItem(EntidadFactory.crearItem('pan'));
		tile.agregarItem(EntidadFactory.crearItem('daga_oxidada'));
		tile.actor = EntidadFactory.crearEntidad('goblin');

		expect(describirTile(tile, verTodo(tile))).toEqual(['Goblin', 'Lleva: rusty dagger', 'Rusty dagger', 'Bread', 'Dirt floor']);
	});

	test('más de tres items | nombra los tres de arriba y cuántos más hay (ITEM-10)', () => {
		const tile = nuevoTile(1);
		['pan', 'hueso', 'pan', 'daga_oxidada', 'escudo_madera'].forEach((id: 'pan') => tile.agregarItem(EntidadFactory.crearItem(id)));

		expect(describirTile(tile, verTodo(tile))).toEqual(['Wooden shield', 'Rusty dagger', 'Bread', 'Y 2 cosas más', 'Dirt floor']);
	});

	test('tile que nunca se vio | no revela nada', () => {
		const tile = nuevoTile(1);
		tile.actor = EntidadFactory.crearEntidad('goblin');

		expect(describirTile(tile, verTodo())).toEqual(['No sabes qué hay ahí.']);
	});

});
