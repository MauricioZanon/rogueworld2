import { ChunkPos } from '../Posicion';

/**
 * Las regiones de la superficie (spec `specs/archivo/30-locaciones-procedurales.md`, LOCR-1): cuadrados de `TAMAÑO_REGION` × `TAMAÑO_REGION`
 * chunks, cada uno con una locación como máximo. Están corridas para que el chunk 0,0 quede en el medio de la región 0,0:
 * la región `rx` tiene los chunks de `cx` entre `4·rx − 2` y `4·rx + 1`.
 */
export const TAMAÑO_REGION = 4;
/** Cuánto se corren: el chunk 0,0 es el tercero de su región. */
const CORRIMIENTO = 2;

/**
 * Una región. Las del subsuelo profundo (SUH-3 de `specs/archivo/63-subsuelo-profundo.md`) tienen, además, su nivel (`cz`, del 2 al 5): cada nivel
 * tiene sus propias locaciones, en las mismas columnas que las de la superficie. Sin el campo, es la de la superficie.
 */
export type RegionPos = { rx: number, ry: number, cz?: number };

/** La región de la superficie de la columna del chunk, de cualquier nivel. */
export function regionDe({ cx, cy }: Pick<ChunkPos, 'cx' | 'cy'> & Partial<ChunkPos>): RegionPos {
	return { rx: Math.floor((cx + CORRIMIENTO) / TAMAÑO_REGION), ry: Math.floor((cy + CORRIMIENTO) / TAMAÑO_REGION) };
}

/** La región del subsuelo profundo del chunk: la de su columna, con su nivel. */
export function regionDelSubsuelo(chunk: ChunkPos): RegionPos {
	return { ...regionDe(chunk), cz: chunk.cz };
}

/** Una copia con solo los campos de una región (lo que se guarda). */
export function copiaDeRegion({ rx, ry, cz }: RegionPos): RegionPos {
	return { rx, ry, ...(cz ? { cz } : {}) };
}

/** El primer chunk de la región (el de menor `cx` y `cy`). */
export function primerChunkDe({ rx, ry }: RegionPos): { cx: number, cy: number } {
	return { cx: (rx * TAMAÑO_REGION) - CORRIMIENTO, cy: (ry * TAMAÑO_REGION) - CORRIMIENTO };
}

export function claveDeRegion({ rx, ry, cz }: RegionPos): string {
	return cz ? `${ rx },${ ry },${ cz }` : `${ rx },${ ry }`;
}
