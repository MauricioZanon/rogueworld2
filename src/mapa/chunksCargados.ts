import type Chunk from './Chunk';
import { PosicionLocal, toString } from './Posicion';
import type Tile from './Tile';

/**
 * Los chunks cargados del `Mapa`, por su clave (`toString`). Sin dependencias, para consultar un tile desde lo que el `Mapa` usa para generarlo
 * (el tiempo que hace) sin crear ciclos de imports ni cargar su chunk. Solo el `Mapa` los agrega y los quita.
 */
export const chunksCargados = new Map<string, Chunk>();

/** El tile de la posición si su chunk está cargado; si no, `undefined` (no lo genera). */
export function tileCargado(posicion: PosicionLocal): Tile | undefined {
	return chunksCargados.get(toString(posicion))?.obtenerTile(posicion);
}

/** Cambia cada vez que cambia un terreno de un chunk cargado, o los chunks que hay: con ella valen los cachés de las habitaciones. */
let version = 0;

export function marcarCambioDeTerreno(): void {
	version++;
}

export function versionDelTerreno(): number {
	return version;
}

const alCargar: ((chunk: Chunk) => void)[] = [];

/** Lo que se hace con cada chunk que se carga, ya con sus actores (los lazos: `mapa/trampas.ts`). Así el `Mapa` no depende de quien lo hace. */
export function alCargarUnChunk(accion: (chunk: Chunk) => void): void {
	alCargar.push(accion);
}

/** Lo llama el `Mapa` al terminar de cargar el chunk. */
export function avisarQueSeCargo(chunk: Chunk): void {
	alCargar.forEach((accion) => accion(chunk));
}
