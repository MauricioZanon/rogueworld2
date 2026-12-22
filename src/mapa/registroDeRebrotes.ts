import { ChunkPos } from './Posicion';
import type Tile from './Tile';

/**
 * Los tiles de los chunks cargados con una feature que vuelve a crecer (`Tile.cambioEn`, RNR-4 de
 * `specs/archivo/53-renovacion-del-mundo.md`): los que hay que revisar cada hora de juego. Se arma al cargar los chunks y no se guarda
 * (lo guardado es el `cambioEn` de cada tile). Solo guarda el estado: la lógica está en `mapa/rebrotes.ts`. Sin dependencias, para
 * que `Tile` lo use y `Mapa.reiniciar` lo vacíe sin ciclos.
 */
export namespace RegistroDeRebrotes {

	const tiles = new Set<Tile>();

	export function agregar(tile: Tile): void {
		tiles.add(tile);
	}

	export function quitar(tile: Tile): void {
		tiles.delete(tile);
	}

	/** Los tiles anotados, como una lista nueva: rebrotar los quita mientras se recorre. */
	export function todos(): Tile[] {
		return [...tiles];
	}

	/** Olvida los tiles del chunk (que se descarga). */
	export function olvidarChunk({ cx, cy, cz }: ChunkPos): void {
		tiles.forEach((tile) => {
			const { posicion } = tile;
			if (posicion.cx === cx && posicion.cy === cy && posicion.cz === cz) tiles.delete(tile);
		});
	}

	export function cantidad(): number {
		return tiles.size;
	}

	export function reiniciar(): void {
		tiles.clear();
	}

}
