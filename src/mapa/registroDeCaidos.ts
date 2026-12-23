import { ChunkPos } from './Posicion';
import type Tile from './Tile';

/**
 * Los tiles de los chunks cargados con un cadáver que se va a levantar (`Item.seLevantaEn`, CRR-4 de `specs/archivo/61-criaturas.md`). Se arma al
 * cargar los chunks y no se guarda (lo guardado es el `seLevantaEn` de cada cadáver). La lógica está en `mapa/caidos.ts`. Sin dependencias,
 * como `RegistroDeRebrotes`.
 */
export namespace RegistroDeCaidos {

	const tiles = new Set<Tile>();

	export function agregar(tile: Tile): void {
		tiles.add(tile);
	}

	export function quitar(tile: Tile): void {
		tiles.delete(tile);
	}

	/** Los tiles anotados, como una lista nueva: levantar a uno lo quita mientras se recorre. */
	export function todos(): Tile[] {
		return tiles.size ? [...tiles] : [];
	}

	/** Olvida los tiles del chunk (que se descarga). */
	export function olvidarChunk({ cx, cy, cz }: ChunkPos): void {
		tiles.forEach((tile) => {
			const { posicion } = tile;
			if (posicion.cx === cx && posicion.cy === cy && posicion.cz === cz) tiles.delete(tile);
		});
	}

	export function reiniciar(): void {
		tiles.clear();
	}

}
