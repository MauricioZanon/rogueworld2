import { ChunkPos, TilePos } from './Posicion';
import Tile from './Tile';

export const TAMAÑO_CHUNK = 25;

export default class Chunk {
	private readonly tiles: Tile[][];
	public readonly posicion: ChunkPos;
	private _modificado = false;

	public constructor ({ cx, cy, cz }: ChunkPos, tiles: Tile[][]) {
		this.posicion = { cx, cy, cz };
		this.tiles = tiles;
		// Desde acá, los cambios de terreno, feature o items de sus tiles lo marcan como modificado; la generación, no.
		tiles.forEach((columna) => columna.forEach((tile) => tile.asignarChunk(this)));
	}

	public obtenerTile (posicion: TilePos): Tile {
		return this.tiles[posicion.tx][posicion.ty];
	}

	/** Todos los tiles, por columna (`tx`) y fila (`ty`). */
	public obtenerTiles (): Tile[] {
		return this.tiles.flat();
	}

	/**
	 * Si a un tile le cambió el terreno, la feature o los items desde que se generó (EST-3 de
	 * `specs/archivo/08-guardar-y-cargar.md`). Solo dice que puede tener diferencias con lo que genera la semilla: el guardado las
	 * compara (un cambio deshecho no deja ninguna). Mover actores no lo marca.
	 */
	public get modificado (): boolean {
		return this._modificado;
	}

	public marcarModificado (): void {
		this._modificado = true;
	}
}
