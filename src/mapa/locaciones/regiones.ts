import { ChunkPos } from '../Posicion';

/**
 * Las regiones de la superficie (spec `specs/archivo/30-locaciones-procedurales.md`, LOCR-1): cuadrados de `TAMAÑO_REGION` × `TAMAÑO_REGION`
 * chunks, cada uno con una locación como máximo. Están corridas para que el chunk 0,0 quede en el medio de la región 0,0:
 * la región `rx` tiene los chunks de `cx` entre `4·rx − 2` y `4·rx + 1`.
 */
export const TAMAÑO_REGION = 4;
/** Cuánto se corren: el chunk 0,0 es el tercero de su región. */
const CORRIMIENTO = 2;

export type RegionPos = { rx: number, ry: number };

/** La región del chunk (de cualquier nivel: las del subsuelo son las de la superficie de arriba). */
export function regionDe({ cx, cy }: Pick<ChunkPos, 'cx' | 'cy'> & Partial<ChunkPos>): RegionPos {
	return { rx: Math.floor((cx + CORRIMIENTO) / TAMAÑO_REGION), ry: Math.floor((cy + CORRIMIENTO) / TAMAÑO_REGION) };
}

/** El primer chunk de la región (el de menor `cx` y `cy`). */
export function primerChunkDe({ rx, ry }: RegionPos): { cx: number, cy: number } {
	return { cx: (rx * TAMAÑO_REGION) - CORRIMIENTO, cy: (ry * TAMAÑO_REGION) - CORRIMIENTO };
}

export function claveDeRegion({ rx, ry }: RegionPos): string {
	return `${ rx },${ ry }`;
}
