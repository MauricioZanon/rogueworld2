import Entidad from '../../entidades/Entidad';
import EntidadFactory from '../../entidades/EntidadFactory';
import { IdEntidad } from '../../types/types';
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
	const { terreno: conRecurso, feature } = recursoNatural(terreno, RNG.getAleatorioDePosicion(x, y, z, CANAL_DE_RECURSOS));
	return { terreno: EntidadFactory.obtenerDefinicion(conRecurso), feature: feature ? EntidadFactory.obtenerDefinicion(feature) : null };
}

/** El canal de `RNG.getAleatorioDePosicion` de los recursos: independiente de la variación del fondo (canal 0). */
export const CANAL_DE_RECURSOS = 1;

/**
 * Los recursos naturales (RECG-2 de `specs/archivo/herramientas-y-recoleccion.md`), de a uno por tile, según su terreno y un número
 * de 0 a 1 propio del tile (`azar`): en el pasto, el 6 % son árboles y el 1 % cada uno arbustos de bayas, ramas caídas,
 * milenrama y zarzales;
 * en la tierra, el 3 % son piedras sueltas; bajo tierra, son vetas de hierro el 5 % de la pared de piedra (que es poca) y el
 * 0,5 % de la de tierra.
 */
const RECURSOS_NATURALES: Partial<Record<IdEntidad, { hasta: number; terreno?: IdEntidad; feature?: IdEntidad }[]>> = {
	piso_pasto: [
		{ hasta: 0.06, terreno: 'arbol' },
		{ hasta: 0.07, feature: 'arbusto_bayas' },
		{ hasta: 0.08, feature: 'ramas_caidas' },
		{ hasta: 0.09, feature: 'planta_milenrama' },
		{ hasta: 0.10, terreno: 'zarzal' },
	],
	piso_tierra: [{ hasta: 0.03, feature: 'piedras_sueltas' }],
	pared_piedra: [{ hasta: 0.05, terreno: 'veta_hierro' }],
	pared_tierra: [{ hasta: 0.005, terreno: 'veta_hierro' }],
};

function recursoNatural (terreno: IdEntidad, azar: number): { terreno: IdEntidad; feature: IdEntidad | null } {
	const recurso = RECURSOS_NATURALES[terreno]?.find(({ hasta }) => azar < hasta);
	return { terreno: recurso?.terreno ?? terreno, feature: recurso?.feature ?? null };
}

function terrenoSubterraneo (ruido: number): 'pared_piedra' | 'pared_tierra' {
	return ruido > 210 ? 'pared_piedra' : 'pared_tierra';
}

function terrenoExterior (ruido: number): 'piso_tierra' | 'pared_piedra' | 'piso_pasto' {
	if (ruido < 75) return 'piso_tierra';
	if (ruido > 210) return 'pared_piedra';
	return 'piso_pasto';
}
