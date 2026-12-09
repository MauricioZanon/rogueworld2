import Entidad from '../../entidades/Entidad';
import EntidadFactory from '../../entidades/EntidadFactory';
import RNG from '../../utils/RNG/RNG';
import Chunk, { TAMAÑO_CHUNK } from '../Chunk';
import { ChunkPos, PosicionLocal, obtenerGlobal } from '../Posicion';
import Tile from '../Tile';

/** Lo que la semilla pone en un tile al generar su chunk. */
export type ContenidoNatural = { terreno: Entidad, feature: Entidad | null };

export function crearChunk ({ cx, cy, cz }: ChunkPos): Chunk {
	const tiles: Tile[][] = [];
	for (let tx = 0; tx < TAMAÑO_CHUNK; tx++) {
		tiles[tx] = [];
		for (let ty = 0; ty < TAMAÑO_CHUNK; ty++) {
			// Solo las coordenadas: la posición recibida puede traer otros campos (un chunk guardado, sus tiles).
			const tile = new Tile({ cx, cy, cz, tx, ty });
			const { terreno, feature } = contenidoNatural(tile.posicion);
			tile.terreno = terreno;
			if (feature) {
				tile.feature = feature;
			}
			tiles[tx][ty] = tile;
		}
	}
	return new Chunk({ cx, cy, cz }, tiles);
}

/**
 * El terreno y la feature que genera la semilla en esa posición, sin crear el tile: depende solo de la semilla y de la
 * posición, y no consume números aleatorios. El guardado lo usa para saber qué cambió en un chunk (EST-3).
 */
export function contenidoNatural (posicion: PosicionLocal): ContenidoNatural {
	const { x, y, z } = obtenerGlobal(posicion);
	const ruido = RNG.getNoise(x, y, z);
	const terreno = posicion.cz > 0 ? terrenoSubterraneo(ruido) : terrenoExterior(ruido);
	return { terreno: EntidadFactory.obtenerDefinicion(terreno), feature: null };
}

function terrenoSubterraneo (ruido: number): 'pared_piedra' | 'pared_tierra' {
	return ruido > 210 ? 'pared_piedra' : 'pared_tierra';
}

function terrenoExterior (ruido: number): 'piso_tierra' | 'pared_piedra' | 'piso_pasto' {
	if (ruido < 75) return 'piso_tierra';
	if (ruido > 210) return 'pared_piedra';
	return 'piso_pasto';
}
