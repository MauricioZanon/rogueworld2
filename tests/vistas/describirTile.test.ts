import { casiMuerto } from '../cuerpoDePrueba';
import { VisionComp } from '../../src/entidades/componentes/VisionComp';
import Entidad from '../../src/entidades/Entidad';
import { Stats } from '../../src/entidades/stats/stats';
import EntidadFactory from '../../src/entidades/EntidadFactory';
import Tile from '../../src/mapa/Tile';
import { describirTile } from '../../src/vistas/gamescreen/utils/describirTile';
import { yaLoDescubrio } from '../sigiloDePrueba';
import { MemoriaDeTiles } from '../../src/entidades/vision/memoria';

function nuevoTile(tx: number): Tile {
	const tile = new Tile({ cx: 0, cy: 0, cz: 1, tx, ty: 0 });
	tile.terreno = EntidadFactory.obtenerDefinicion('dirt_floor');
	return tile;
}

function verTodo(...tiles: Tile[]): VisionComp {
	return { rango: 9, tilesVisibles: new Set(tiles), memoria: new MemoriaDeTiles(tiles.map((tile) => [tile, tile.simbolo])) };
}

describe('describirTile (look)', () => {

	test('tile visible con solo terreno | nombra el terreno', () => {
		const tile = nuevoTile(1);

		expect(describirTile(tile, verTodo(tile))).toEqual(['Dirt floor']);
	});

	test('tile visible con actor y feature | nombra el actor, la feature y el terreno, en ese orden', () => {
		const tile = nuevoTile(1);
		tile.feature = EntidadFactory.obtenerDefinicion('grave');
		tile.actor = EntidadFactory.crearEntidad('goblin');

		expect(describirTile(tile, verTodo(tile))).toEqual(['Goblin', 'Carries: rusty dagger', 'Grave', 'Dirt floor']);
	});

	test('actor herido | lo indica según la salud que le queda', () => {
		const tile = nuevoTile(1);
		const goblin: Entidad = EntidadFactory.crearEntidad('goblin');
		tile.actor = goblin;
		const salud = goblin.statsComp.salud;

		const maxima = Stats.valor(goblin, 'saludMaxima');
		salud.actual = maxima - 1;
		expect(describirTile(tile, verTodo(tile))[0]).toBe('Goblin (wounded)');

		salud.actual = Math.floor(maxima / 4);
		expect(describirTile(tile, verTodo(tile))[0]).toBe('Goblin (badly wounded)');
	});

	test('actor que huye | lo dice, con la salud o sin ella (IAI-3)', () => {
		const tile = nuevoTile(1);
		const goblin: Entidad = EntidadFactory.crearEntidad('goblin');
		tile.actor = goblin;
		goblin.aiComp.estadoActual = 'flee';

		expect(describirTile(tile, verTodo(tile))[0]).toBe('Goblin (fleeing)');

		goblin.statsComp.salud.actual = 3;
		expect(describirTile(tile, verTodo(tile))[0]).toBe('Goblin (badly wounded, fleeing)');
	});

	test('el tile del jugador | se describe como "Tú"', () => {
		const tile = nuevoTile(1);
		const jugador = EntidadFactory.crearEntidad('player');
		tile.actor = jugador;

		expect(describirTile(tile, verTodo(tile), jugador)).toEqual(['You', 'Dirt floor']);
	});

	test('un goblin a la vista, con el jugador | agrega qué tan peligroso parece (PEL-2)', () => {
		const tile = nuevoTile(1);
		const jugador = EntidadFactory.crearEntidad('player');
		nuevoTile(2).actor = jugador;
		tile.actor = yaLoDescubrio(EntidadFactory.crearEntidad('goblin'));

		expect(describirTile(tile, verTodo(tile), jugador)).toEqual(['Goblin', 'Carries: rusty dagger', 'Looks as strong as you', 'Dirt floor']);
	});

	test('un goblin con el jugador a punto de morir | parece más fuerte', () => {
		const tile = nuevoTile(1);
		const jugador = EntidadFactory.crearEntidad('player');
		casiMuerto(jugador);
		tile.actor = EntidadFactory.crearEntidad('goblin');

		expect(describirTile(tile, verTodo(tile), jugador)[2]).toMatch(/^Looks (stronger than you|deadly)$/);
	});

	test('el tile del jugador | no dice qué tan peligroso parece', () => {
		const tile = nuevoTile(1);
		const jugador = EntidadFactory.crearEntidad('player');
		tile.actor = jugador;

		expect(describirTile(tile, verTodo(tile), jugador).some((linea) => linea.startsWith('Looks'))).toBe(false);
	});

	test('tile recordado que ya no se ve | no muestra lo que hay ahora, solo lo que se recuerda', () => {
		const tile = nuevoTile(1);
		const vision = verTodo(tile);
		vision.tilesVisibles = new Set();
		tile.actor = EntidadFactory.crearEntidad('goblin');

		const descripcion = describirTile(tile, vision);

		expect(descripcion.join(' ')).not.toMatch(/goblin/i);
		expect(descripcion).toEqual(['You can\'t see it from here.', 'You remember it like this: .']);
	});

	test('tile visible con items | los nombra después del actor, de arriba hacia abajo (ITEM-10)', () => {
		const tile = nuevoTile(1);
		tile.agregarItem(EntidadFactory.crearItem('bread'));
		tile.agregarItem(EntidadFactory.crearItem('rusty_dagger'));
		tile.actor = EntidadFactory.crearEntidad('goblin');

		expect(describirTile(tile, verTodo(tile))).toEqual(['Goblin', 'Carries: rusty dagger', 'Rusty dagger', 'Bread', 'Dirt floor']);
	});

	test('más de tres items | nombra los tres de arriba y cuántos más hay (ITEM-10)', () => {
		const tile = nuevoTile(1);
		['bread', 'bone', 'bread', 'rusty_dagger', 'wooden_shield'].forEach((id: 'bread') => tile.agregarItem(EntidadFactory.crearItem(id)));

		expect(describirTile(tile, verTodo(tile))).toEqual(['Wooden shield', 'Rusty dagger', 'Bread', 'And 2 more things', 'Dirt floor']);
	});

	test('tile que nunca se vio | no revela nada', () => {
		const tile = nuevoTile(1);
		tile.actor = EntidadFactory.crearEntidad('goblin');

		expect(describirTile(tile, verTodo())).toEqual(['You don\'t know what\'s there.']);
	});

});
