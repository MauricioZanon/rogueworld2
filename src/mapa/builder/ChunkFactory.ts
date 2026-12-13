import { DatosBioma } from '../../datos/esquemas/biomas';
import Entidad from '../../entidades/Entidad';
import EntidadFactory from '../../entidades/EntidadFactory';
import { IdEntidad } from '../../types/types';
import RNG from '../../utils/RNG/RNG';
import { biomaDelTileEn } from '../biomas/biomas';
import { percentil } from '../biomas/clima';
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
 * posición, y no consume números aleatorios. El guardado lo usa para saber qué cambió en un chunk (EST-3). En la
 * superficie, los da el bioma del tile (spec `specs/archivo/biomas.md`, BIOT-1); el subsuelo no tiene biomas todavía.
 */
export function contenidoNatural (posicion: PosicionLocal): ContenidoNatural {
	const { x, y, z } = obtenerGlobal(posicion);
	const azar = RNG.getAleatorioDePosicion(x, y, z, CANAL_DE_RECURSOS);
	const { terreno, feature } = posicion.cz > 0
		? recursoDelSubsuelo(terrenoSubterraneo(RNG.getNoise(x, y, z)), azar)
		: delBioma(biomaDelTileEn(x, y), x, y, azar);
	return { terreno: EntidadFactory.obtenerDefinicion(terreno), feature: feature ? EntidadFactory.obtenerDefinicion(feature) : null };
}

/** El canal de `RNG.getAleatorioDePosicion` de los recursos: independiente de la variación del fondo (canal 0). */
export const CANAL_DE_RECURSOS = 1;

/** El desvío estándar del ruido de detalle (`RNG.getNoise` / 255, medido): con él se pasa a percentiles. */
const DESVIO_DEL_DETALLE = 0.14;

type Recurso = { terreno: IdEntidad; feature: IdEntidad | null };

/**
 * El terreno de un tile de la superficie en su bioma: el de la capa de su ruido de detalle (en percentiles, con la escala
 * del bioma) y, con el número del tile (`azar`, de 0 a 1), el recurso de ese terreno: las chances se acumulan en el orden
 * de los datos. Los ids ya se validaron al cargar los biomas.
 */
function delBioma (bioma: DatosBioma, x: number, y: number, azar: number): Recurso {
	const escala = bioma.terreno.escala ?? 1;
	const ruido = percentil(RNG.getNoise(x * escala, y * escala, 0) / 255, DESVIO_DEL_DETALLE);
	const { capas } = bioma.terreno;
	const terreno = (capas.find(({ hasta }) => hasta === undefined || ruido < hasta) ?? capas[capas.length - 1]).id as IdEntidad;
	let acumulado = 0;
	for (const recurso of bioma.recursos?.[terreno] ?? []) {
		acumulado += recurso.chance;
		if (azar < acumulado) {
			return { terreno: (recurso.terreno ?? terreno) as IdEntidad, feature: (recurso.feature ?? null) as IdEntidad | null };
		}
	}
	return { terreno, feature: null };
}

/**
 * Los recursos del subsuelo (RECG-2 de `specs/archivo/herramientas-y-recoleccion.md`), según su terreno y un número de 0 a 1
 * propio del tile (`azar`): son vetas de hierro el 5 % de la pared de piedra (que es poca) y el 0,5 % de la de tierra. Los
 * de la superficie son de cada bioma (`biomas.json`).
 */
const RECURSOS_DEL_SUBSUELO: Partial<Record<IdEntidad, { hasta: number; terreno: IdEntidad }[]>> = {
	pared_piedra: [{ hasta: 0.05, terreno: 'veta_hierro' }],
	pared_tierra: [{ hasta: 0.005, terreno: 'veta_hierro' }],
};

function recursoDelSubsuelo (terreno: IdEntidad, azar: number): Recurso {
	const recurso = RECURSOS_DEL_SUBSUELO[terreno]?.find(({ hasta }) => azar < hasta);
	return { terreno: recurso?.terreno ?? terreno, feature: null };
}

function terrenoSubterraneo (ruido: number): 'pared_piedra' | 'pared_tierra' {
	return ruido > 210 ? 'pared_piedra' : 'pared_tierra';
}
