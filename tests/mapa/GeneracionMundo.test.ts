import Chunk, { TAMAÑO_CHUNK } from '../../src/mapa/Chunk';
import Mapa from '../../src/mapa/Mapa';
import { toString } from '../../src/mapa/Posicion';
import { crearChunk } from '../../src/mapa/builder/ChunkFactory';
import { crearMundoInicial } from '../../src/mapa/builder/WorldBuilder';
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
