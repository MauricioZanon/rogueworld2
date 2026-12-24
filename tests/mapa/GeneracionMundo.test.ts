import EntidadFactory from '../../src/entidades/EntidadFactory';
import Chunk, { TAMAÑO_CHUNK } from '../../src/mapa/Chunk';
import Mapa from '../../src/mapa/Mapa';
import { PosicionLocal, obtenerGlobal, obtenerLocal, toString } from '../../src/mapa/Posicion';
import { useStore } from '../../src/store/store';
import { crearChunk } from '../../src/mapa/builder/ChunkFactory';
import { crearMundoInicial } from '../../src/mapa/builder/WorldBuilder';
import { EventManager } from '../../src/utils/event-manager/eventManager';
import RNG from '../../src/utils/RNG/RNG';
import Entidad from '../../src/entidades/Entidad';
import EntidadRepository from '../../src/entidades/EntidadRepository';
import { Tipo } from '../../src/entidades/Tipos';
import Tile from '../../src/mapa/Tile';
import { Direcciones } from '../../src/mapa/Direcciones';
import { usarVariantes } from '../../src/mapa/locaciones/locaciones';
import { Flag } from '../../src/types/types';

// El mundo de antes de las variantes (spec `specs/archivo/47-variantes-de-locaciones.md`, VAR-6): la cueva, de goblins, y las demás, normales.
beforeEach(() => usarVariantes({ cave: 'goblin_cave' }));
afterAll(() => usarVariantes(null));

/** Una línea por tile: posición, terreno, feature y actor. */
function describirChunk(chunk: Chunk): string[] {
	const lineas: string[] = [];
	for (let tx = 0; tx < TAMAÑO_CHUNK; tx++) {
		for (let ty = 0; ty < TAMAÑO_CHUNK; ty++) {
			const tile = chunk.obtenerTile({ tx, ty });
			const terreno = tile.terreno?.id ?? '';
			const feature = tile.feature?.id ?? '';
			const actor = tile.actor?.id ?? '';
			lineas.push(`${ toString(chunk.posicion) } ${ tx },${ ty }: ${ terreno }|${ feature }|${ actor }`);
		}
	}
	return lineas;
}

function describirMundo(): string[] {
	return Mapa.obtenerChunksGenerados().flatMap(describirChunk).sort();
}

function generarMundo(semilla: number | string): string[] {
	RNG.setSemilla(semilla);
	Mapa.reiniciar();
	crearMundoInicial();
	return describirMundo();
}

describe('generación del mundo con semilla', () => {

	test('chunk 0,0,0 con la misma semilla | mismo terreno en cada tile', () => {
		RNG.setSemilla(42);
		const primero = describirChunk(crearChunk({ cx: 0, cy: 0, cz: 0 }));
		RNG.setSemilla(42);
		const segundo = describirChunk(crearChunk({ cx: 0, cy: 0, cz: 0 }));

		expect(segundo).toEqual(primero);
	});

	test('chunk 0,0,0 con semillas distintas | terreno distinto', () => {
		RNG.setSemilla(1);
		const primero = describirChunk(crearChunk({ cx: 0, cy: 0, cz: 0 }));
		RNG.setSemilla(2);
		const segundo = describirChunk(crearChunk({ cx: 0, cy: 0, cz: 0 }));

		expect(segundo).not.toEqual(primero);
	});

	test('crearMundoInicial con la misma semilla | misma cueva y mismos goblins', () => {
		const primero = generarMundo('mundo de prueba');
		const segundo = generarMundo('mundo de prueba');

		expect(primero.some((linea) => linea.endsWith('|goblin'))).toBe(true);
		expect(segundo).toEqual(primero);
	});

	test('crearMundoInicial con semillas distintas | mundos distintos', () => {
		const primero = generarMundo(1);
		const segundo = generarMundo(2);

		expect(segundo).not.toEqual(primero);
	});

});

describe('posición inicial del jugador (B5)', () => {

	// Antes del arreglo, el jugador aparecía dentro de una pared en el 14 % de las semillas.
	test.each(Array.from({ length: 50 }, (_, i) => `j${ i }`))('semilla %s | el jugador empieza en un tile transitable, cerca de (12,12)', (semilla) => {
		RNG.setSemilla(semilla);
		Mapa.reiniciar();
		EventManager.reiniciar();
		const jugador = EntidadFactory.crearEntidad('player');

		crearMundoInicial(jugador);

		const tile = Mapa.obtenerTile(jugador.posicion);
		expect(tile.actor).toBe(jugador);
		expect(tile.terreno.flags.has('INTRANSITABLE')).toBe(false);
		const { x, y, z } = obtenerGlobal(jugador.posicion);
		expect(z).toBe(0);
		expect(Math.max(Math.abs(x - 12), Math.abs(y - 12))).toBeLessThanOrEqual(TAMAÑO_CHUNK);
	});

	test('el store tiene otro jugador | ubica al recibido y no lee el store', () => {
		RNG.setSemilla('j0');
		Mapa.reiniciar();
		EventManager.reiniciar();
		const delStore = EntidadFactory.crearEntidad('player');
		useStore.getState().usarComoPlayer(delStore);
		const jugador = EntidadFactory.crearEntidad('player');

		crearMundoInicial(jugador);

		expect(Mapa.obtenerTile(jugador.posicion).actor).toBe(jugador);
		expect(jugador.visionComp.tilesVisibles.size).toBeGreaterThan(0);
		expect(delStore.posicion).toBeUndefined();
	});

	test('sin jugador | arma el mundo sin ubicar a nadie', () => {
		RNG.setSemilla('j0');
		Mapa.reiniciar();
		EventManager.reiniciar();
		const delStore = EntidadFactory.crearEntidad('player');
		useStore.getState().usarComoPlayer(delStore);

		crearMundoInicial();

		expect(delStore.posicion).toBeUndefined();
	});

});

describe('buscarTileLibreCercano', () => {

	const CENTRO: PosicionLocal = { cx: 0, cy: 0, cz: 1, tx: 5, ty: 5 };

	beforeEach(() => {
		RNG.setSemilla('libre');
		Mapa.reiniciar();
	});

	test('el tile pedido está libre | lo devuelve', () => {
		const tile = Mapa.obtenerTile(CENTRO);
		tile.terreno = EntidadFactory.obtenerDefinicion('dirt_floor');

		expect(Mapa.buscarTileLibreCercano(CENTRO)).toBe(tile);
	});

	test('el tile pedido es pared y hay un piso a dos tiles | devuelve ese piso', () => {
		// En z = 1 todo es pared.
		const piso = Mapa.obtenerTile({ ...CENTRO, tx: 7 });
		piso.terreno = EntidadFactory.obtenerDefinicion('dirt_floor');

		expect(Mapa.buscarTileLibreCercano(CENTRO)).toBe(piso);
	});

	test('el piso más cercano tiene un actor | devuelve el siguiente libre', () => {
		const ocupado = Mapa.obtenerTile({ ...CENTRO, tx: 6 });
		ocupado.terreno = EntidadFactory.obtenerDefinicion('dirt_floor');
		ocupado.actor = EntidadFactory.crearEntidad('goblin');
		const libre = Mapa.obtenerTile({ ...CENTRO, tx: 2 });
		libre.terreno = EntidadFactory.obtenerDefinicion('dirt_floor');

		expect(Mapa.buscarTileLibreCercano(CENTRO)).toBe(libre);
	});

	test('no hay ningún tile libre dentro del radio | null', () => {
		expect(Mapa.buscarTileLibreCercano(CENTRO, 3)).toBeNull();
	});

});

describe('goblins de la cueva (B1)', () => {

	// Antes del arreglo, 10 de estas 30 semillas dejaban goblins fuera del mapa.
	test.each(Array.from({ length: 30 }, (_, i) => `s${ i }`))('semilla %s | 20 goblins, cada uno en su propio tile transitable', (semilla) => {
		RNG.setSemilla(semilla);
		Mapa.reiniciar();
		EventManager.reiniciar();

		crearMundoInicial();

		// En la cola también están los no muertos de la cripta.
		const goblins = EventManager.obtenerActores().filter((actor) => actor.faccion === 'goblins');
		expect(goblins).toHaveLength(20);
		const tiles = goblins.map((goblin) => Mapa.obtenerTile(goblin.posicion));
		tiles.forEach((tile, i) => {
			expect(tile.actor).toBe(goblins[i]);
			expect(tile.terreno.flags.has('INTRANSITABLE')).toBe(false);
		});
		expect(new Set(tiles).size).toBe(20);
	});

	// IAD-4 de `specs/archivo/14-ia-ampliada.md`: uno de cada cinco es arquero y uno de cada diez, chamán.
	test('la cueva | 12 goblins, 2 exploradores, 4 arqueros y 2 chamanes', () => {
		RNG.setSemilla('s0');
		Mapa.reiniciar();
		EventManager.reiniciar();

		crearMundoInicial();

		const ids = EventManager.obtenerActores().filter((actor) => actor.faccion === 'goblins').map((actor) => actor.id);
		expect(ids.filter((id) => id === 'goblin')).toHaveLength(12);
		expect(ids.filter((id) => id === 'goblin_scout')).toHaveLength(2);
		expect(ids.filter((id) => id === 'goblin_archer')).toHaveLength(4);
		expect(ids.filter((id) => id === 'goblin_shaman')).toHaveLength(2);
	});

});

describe('mundo inicial', () => {

	const SEMILLAS = Array.from({ length: 10 }, (_, i) => `inicio${ i }`);

	function tileGlobal(x: number, y: number, z: number): Tile {
		return Mapa.obtenerTile(obtenerLocal({ x, y, z }));
	}

	/** El tile más cercano a (x, y, z), dentro del radio, con una feature que tiene el flag. */
	function buscarFeature(x: number, y: number, z: number, radio: number, flag: Flag): Tile | null {
		for (let r = 0; r <= radio; r++) {
			for (let dx = -r; dx <= r; dx++) {
				for (let dy = -r; dy <= r; dy++) {
					if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue;
					const tile = tileGlobal(x + dx, y + dy, z);
					if (tile.feature?.flags.has(flag)) return tile;
				}
			}
		}
		return null;
	}

	/**
	 * Si el jugador puede pasar por el terreno con lo que hay en el mundo (spec `specs/archivo/20-cerraduras-y-barreras.md`): las puertas
	 * se abren (con la llave, destrabándolas), la palanca levanta los rastrillos y el derrumbe se despeja con la pata de cabra.
	 */
	function sePuedePasar(terreno: Entidad): boolean {
		if (!terreno.flags.has('INTRANSITABLE') || terreno.abrir || terreno.cerradura || terreno.tranca) return true;
		return terreno.id === 'portcullis' || terreno.id === 'rubble';
	}

	/** Los tiles transitables alcanzables desde el tile, caminando en 8 direcciones y abriendo puertas (con un tope). */
	function alcanzables(desde: Tile, tope = 20000): Tile[] {
		const vistos = new Set<Tile>([desde]);
		const pendientes = [desde];
		while (pendientes.length && vistos.size < tope) {
			const { x, y, z } = obtenerGlobal(pendientes.pop().posicion);
			Direcciones.TODAS.forEach((d) => {
				const vecino = tileGlobal(x + d.x, y + d.y, z);
				if (!vistos.has(vecino) && sePuedePasar(vecino.terreno)) {
					vistos.add(vecino);
					pendientes.push(vecino);
				}
			});
		}
		return [...vistos];
	}

	let jugador: Entidad;

	function crearMundo(semilla: string): void {
		RNG.setSemilla(semilla);
		Mapa.reiniciar();
		EventManager.reiniciar();
		jugador = EntidadFactory.crearEntidad('player');
		crearMundoInicial(jugador);
	}

	/**
	 * Las vetas de los metales mágicos (`specs/archivo/60-materiales-y-equipo.md`) y los terrenos del subsuelo profundo (`specs/archivo/63-subsuelo-profundo.md`)
	 * no están en el muestrario: se buscan en lo profundo.
	 */
	const SOLO_EN_LO_PROFUNDO = [
		'mithril_vein', 'orichalcum_vein', 'adamantine_vein', 'moss_floor', 'hot_rock_floor', 'magma', 'giant_mushroom', 'glowing_mushroom_column',
	];

	test.each(SEMILLAS)('semilla %s | el jugador empieza en (12,12) y ve un tile de cada terreno', (semilla) => {
		crearMundo(semilla);

		expect(obtenerGlobal(jugador.posicion)).toEqual({ x: 12, y: 12, z: 0 });
		const terrenosVisibles = new Set([...jugador.visionComp.tilesVisibles].map((tile) => tile.terreno.id));
		const terrenos = EntidadRepository.obtenerEntidades().filter((entidad) => entidad.tipo === Tipo.TERRENO);
		expect(terrenos.length).toBeGreaterThan(0);
		terrenos.filter(({ id }) => !SOLO_EN_LO_PROFUNDO.includes(id)).forEach((terreno) => expect(terrenosVisibles).toContain(terreno.id));
		SOLO_EN_LO_PROFUNDO.forEach((id) => expect(terrenosVisibles).not.toContain(id));
	});

	test.each(SEMILLAS)('semilla %s | el claro inicial conserva el terreno natural y solo convierte en piso lo intransitable', (semilla) => {
		crearMundo(semilla);
		// El terreno de un chunk depende solo de la semilla y sus coordenadas: este es el de antes del claro.
		const natural = crearChunk({ cx: 0, cy: 0, cz: 0 });

		// Las filas 8 y 9 son el muestrario; el claro va de (5,8) a (24,13).
		for (let tx = 8; tx <= 24; tx++) {
			for (let ty = 10; ty <= 13; ty++) {
				const antes = natural.obtenerTile({ tx, ty }).terreno;
				const ahora = Mapa.obtenerTile({ cx: 0, cy: 0, cz: 0, tx, ty }).terreno;
				expect(ahora.flags.has('INTRANSITABLE')).toBe(false);
				if (!antes.flags.has('INTRANSITABLE')) {
					expect(ahora).toBe(antes);
				}
			}
		}
	});

	// Spec `specs/archivo/47-variantes-de-locaciones.md`: con el sorteo, cualquiera de las del inicio puede ser una variante.
	test.each(Array.from({ length: 30 }, (_, i) => `sorteo${ i }`))('semilla %s, con el sorteo de variantes | el jugador empieza donde siempre y las tres entradas llevan a su subida', (semilla) => {
		usarVariantes(null);
		crearMundo(semilla);

		expect(obtenerGlobal(jugador.posicion)).toEqual({ x: 12, y: 12, z: 0 });
		[[0, -4 * TAMAÑO_CHUNK], [12, 12 + (4 * TAMAÑO_CHUNK)], [12 - (4 * TAMAÑO_CHUNK), 12]].forEach(([cerca, lejos]) => {
			const bajada = buscarFeature(cerca, lejos, 0, TAMAÑO_CHUNK, 'BAJADA');
			const { x, y } = obtenerGlobal(bajada.posicion);
			expect(tileGlobal(x, y, 1).feature?.flags.has('SUBIDA')).toBe(true);
			expect(tileGlobal(x, y, 1).terreno.flags.has('INTRANSITABLE')).toBe(false);
		});
	});

	test('el claro inicial no es un rectángulo de pasto si el terreno natural es otro', () => {
		// Con esta semilla, el terreno alrededor del jugador es tierra.
		const semilla = SEMILLAS.find((s) => {
			RNG.setSemilla(s);
			return crearChunk({ cx: 0, cy: 0, cz: 0 }).obtenerTile({ tx: 12, ty: 12 }).terreno.id === 'dirt_floor';
		});
		expect(semilla).toBeDefined();
		crearMundo(semilla);

		expect(Mapa.obtenerTile(jugador.posicion).terreno.id).toBe('dirt_floor');
	});

	test.each(SEMILLAS)('semilla %s | la entrada de la cueva está 4 chunks al norte de (0,0) y lleva a la cueva con los goblins', (semilla) => {
		crearMundo(semilla);

		expect(buscarFeature(0, 0, 0, 5, 'BAJADA')).toBeNull();
		const bajada = buscarFeature(0, -4 * TAMAÑO_CHUNK, 0, TAMAÑO_CHUNK, 'BAJADA');
		expect(bajada).not.toBeNull();
		expect(bajada.estaLibre()).toBe(true);
		const { x, y } = obtenerGlobal(bajada.posicion);
		const subida = tileGlobal(x, y, 1);
		expect(subida.feature?.flags.has('SUBIDA')).toBe(true);
		const cueva = new Set(alcanzables(subida));
		const goblins = EventManager.obtenerActores().filter((actor) => actor.faccion === 'goblins');
		expect(goblins).toHaveLength(20);
		goblins.forEach((goblin) => expect(cueva.has(Mapa.obtenerTile(goblin.posicion))).toBe(true));
	});

	test.each(SEMILLAS)('semilla %s | la entrada del dungeon está 4 chunks al sur del jugador y lleva a sus habitaciones', (semilla) => {
		crearMundo(semilla);

		const bajada = buscarFeature(12, 12 + 4 * TAMAÑO_CHUNK, 0, TAMAÑO_CHUNK, 'BAJADA');
		expect(bajada).not.toBeNull();
		expect(bajada.estaLibre()).toBe(true);
		const { x, y } = obtenerGlobal(bajada.posicion);
		const subida = tileGlobal(x, y, 1);
		expect(subida.feature?.flags.has('SUBIDA')).toBe(true);
		expect(subida.terreno.id).toBe('brick_floor');
		// Al menos 12 habitaciones de 3×3 por dentro, conectadas por puertas.
		const pisosDelDungeon = alcanzables(subida).filter((tile) => tile.terreno.id === 'brick_floor');
		expect(pisosDelDungeon.length).toBeGreaterThanOrEqual(12 * 9);
	});

	test.each(SEMILLAS)('semilla %s | hay barreras: el mausoleo con llave y la llave en una tumba, rastrillos y una palanca, una puerta trabada en el dungeon y un derrumbe en la cueva (BARI-5)', (semilla) => {
		crearMundo(semilla);
		const tiles = Mapa.obtenerChunksGenerados().flatMap((chunk) => chunk.obtenerTiles());
		const terrenos = new Set(tiles.map((tile) => tile.terreno.id));
		const x = 12 - (4 * TAMAÑO_CHUNK);

		expect(tileGlobal(x, 14, 0).terreno.id).toBe('locked_mausoleum_door');
		const llave = tiles.find((tile) => tile.items.some((item) => item.id === 'mausoleum_key'));
		expect(llave.feature?.id).toBe('grave');
		expect(terrenos).toContain('portcullis');
		expect(tiles.some((tile) => tile.feature?.id === 'lever_up')).toBe(true);
		expect(tiles.some((tile) => tile.terreno.tranca && tile.posicion.cz === 1)).toBe(true);
		const derrumbes = tiles.filter((tile) => tile.terreno.id === 'rubble' && tile.posicion.cz === 1);
		expect(derrumbes.length).toBeGreaterThanOrEqual(1);
		expect(tiles.some((tile) => tile.posicion.cz === 1 && tile.items.some((item) => item.id === 'crowbar'))).toBe(true);
	});

	test.each(SEMILLAS)('semilla %s | los libros: el manual en el dungeon, el herbario sobre el altar y el patrón junto a la pata de cabra (APC-4 de specs/archivo/22-aprender-recetas.md)', (semilla) => {
		crearMundo(semilla);
		const tiles = Mapa.obtenerChunksGenerados().flatMap((chunk) => chunk.obtenerTiles());
		const con = (id: string): Tile[] => tiles.filter((tile) => tile.items.some((item) => item.id === id));

		const manual = con('fletchers_handbook');
		expect(manual).toHaveLength(1);
		expect(manual[0].posicion.cz).toBe(1);
		expect(manual[0].terreno.id).toBe('brick_floor');
		const herbario = con('herbal');
		expect(herbario).toHaveLength(1);
		expect(herbario[0].feature?.id).toBe('altar');
		const patron = con('leather_armor_pattern');
		expect(patron).toHaveLength(1);
		expect(patron[0].items.map((item) => item.id)).toContain('crowbar');
	});

	test.each(SEMILLAS)('semilla %s | el cementerio está 4 chunks al oeste del jugador y su cripta tiene a los no muertos', (semilla) => {
		crearMundo(semilla);

		const x = 12 - (4 * TAMAÑO_CHUNK);
		const bajada = tileGlobal(x, 12, 0);
		expect(bajada.feature?.flags.has('BAJADA')).toBe(true);
		expect(tileGlobal(x - 10, 12, 0).terreno.id).toBe('iron_fence');
		const subida = tileGlobal(x, 12, 1);
		expect(subida.feature?.flags.has('SUBIDA')).toBe(true);
		const cripta = new Set(alcanzables(subida));
		const noMuertos = EventManager.obtenerActores().filter((actor) => actor.id === 'skeleton' || actor.id === 'zombie');
		expect(noMuertos.length).toBeGreaterThan(6);
		noMuertos.forEach((actor) => expect(cripta.has(Mapa.obtenerTile(actor.posicion))).toBe(true));
	});

});
