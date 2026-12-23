import { locacionDeLaRegion } from '../../mapa/locaciones/locaciones';
import type { RegionPos } from '../../mapa/locaciones/regiones';
import type { ChunkPos } from '../../mapa/Posicion';
import type { Encargo } from './tipos';

/** Dónde se cumplen y se cobran los encargos (spec `specs/archivo/59-encargos.md`), en chunks de la superficie: para el mapa del mundo. */

/** El chunk del centro de la locación de la región. */
export function chunkDeLaRegion(region: RegionPos): ChunkPos {
	const { cx, cy } = locacionDeLaRegion(region).centro;
	return { cx, cy, cz: 0 };
}

/** El chunk al que hay que ir a cumplirlo, o `null` si no hay uno (traer algo). */
export function chunkDelObjetivo(encargo: Encargo): ChunkPos | null {
	if (encargo.tipo === 'traer') return null;
	return encargo.tipo === 'cazar' ? { ...encargo.objetivo.chunk } : chunkDeLaRegion(encargo.objetivo.region);
}
