import EntidadFactory from '../../src/entidades/EntidadFactory';
import Chunk, { TAMAÑO_CHUNK } from '../../src/mapa/Chunk';
import Mapa from '../../src/mapa/Mapa';
import { PosicionLocal, obtenerGlobal, toString } from '../../src/mapa/Posicion';
import { useStore } from '../../src/store/store';
import { crearChunk } from '../../src/mapa/builder/ChunkFactory';
import { crearMundoInicial } from '../../src/mapa/builder/WorldBuilder';
import { EventManager } from '../../src/utils/event-manager/eventManager';
import RNG from '../../src/utils/RNG/RNG';

/** Una línea por tile: posición, terreno, feature y actor. */
function describirChunk(chunk: Chunk): string[] {
	const lineas: string[] = [];
	for (let tx = 0; tx < TAMAÑO_CHUNK; tx++) {
		for (let ty = 0; ty < TAMAÑO_CHUNK; ty++) {
			const tile = chunk.obtenerTile({ tx, ty });
			const terreno = tile.terreno?.nombreComp.nombre ?? '';
			const feature = tile.feature?.nombreComp.nombre ?? '';
			const actor = tile.actor?.nombreComp.nombre ?? '';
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
		useStore.getState().usarComoPlayer(jugador);

		crearMundoInicial();

		const tile = Mapa.obtenerTile(jugador.posicion);
		expect(tile.actor).toBe(jugador);
		expect(tile.terreno.flags.has('INTRANSITABLE')).toBe(false);
		const { x, y, z } = obtenerGlobal(jugador.posicion);
		expect(z).toBe(0);
		expect(Math.max(Math.abs(x - 12), Math.abs(y - 12))).toBeLessThanOrEqual(TAMAÑO_CHUNK);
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
		tile.terreno = EntidadFactory.crearEntidad('dirt floor');

		expect(Mapa.buscarTileLibreCercano(CENTRO)).toBe(tile);
	});

	test('el tile pedido es pared y hay un piso a dos tiles | devuelve ese piso', () => {
		// En z = 1 todo es pared.
		const piso = Mapa.obtenerTile({ ...CENTRO, tx: 7 });
		piso.terreno = EntidadFactory.crearEntidad('dirt floor');

		expect(Mapa.buscarTileLibreCercano(CENTRO)).toBe(piso);
	});

	test('el piso más cercano tiene un actor | devuelve el siguiente libre', () => {
		const ocupado = Mapa.obtenerTile({ ...CENTRO, tx: 6 });
		ocupado.terreno = EntidadFactory.crearEntidad('dirt floor');
		ocupado.actor = EntidadFactory.crearEntidad('goblin');
		const libre = Mapa.obtenerTile({ ...CENTRO, tx: 2 });
		libre.terreno = EntidadFactory.crearEntidad('dirt floor');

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

		const goblins = EventManager.obtenerCola();
		expect(goblins).toHaveLength(20);
		const tiles = goblins.map((goblin) => Mapa.obtenerTile(goblin.posicion));
		tiles.forEach((tile, i) => {
			expect(tile.actor).toBe(goblins[i]);
			expect(tile.terreno.flags.has('INTRANSITABLE')).toBe(false);
		});
		expect(new Set(tiles).size).toBe(20);
	});

});
