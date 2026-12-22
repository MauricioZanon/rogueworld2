import { ChunkPos, toString } from './Posicion';
import type { ChunkSerializado, TileSerializado } from './serializacionMapa';

/**
 * Las diferencias de los chunks descargados con lo que genera la semilla (PLD-1 de `specs/archivo/52-partidas-largas.md`): lo que
 * queda de un chunk modificado al salir del `Map` de `Mapa` (`Mapa.descargarLejanos`), y lo que se le aplica al volver a
 * generarlo (`Mapa.obtenerChunk`). Es lo que guarda la partida, junto con los chunks cargados modificados. Sin
 * dependencias de valores, para que `Mapa` lo importe sin ciclos.
 */
export namespace ChunksDescargados {

	const chunks = new Map<string, ChunkSerializado>();
	/** Los tiles de cada diferencia, por `tx * 1000 + ty`: para las consultas sin cargar (`Mapa.terrenoSinCargar`). */
	const indices = new Map<string, Map<number, TileSerializado>>();

	/** Guarda la diferencia del chunk (reemplaza la que hubiera). */
	export function guardar(chunk: ChunkSerializado): void {
		const clave = toString(chunk);
		chunks.set(clave, chunk);
		indices.delete(clave);
	}

	/** La diferencia guardada del chunk, que deja de estar en el almacén; `undefined` si no hay. */
	export function tomar(chunk: ChunkPos): ChunkSerializado | undefined {
		const clave = toString(chunk);
		const datos = chunks.get(clave);
		chunks.delete(clave);
		indices.delete(clave);
		return datos;
	}

	/** La diferencia guardada del chunk, sin quitarla; `undefined` si no hay. */
	export function obtener(chunk: ChunkPos): ChunkSerializado | undefined {
		return chunks.get(toString(chunk));
	}

	/** Lo guardado de un tile del chunk, si difiere de lo que genera la semilla. */
	export function tileEn(chunk: ChunkPos, tx: number, ty: number): TileSerializado | undefined {
		const clave = toString(chunk);
		const datos = chunks.get(clave);
		if (!datos) return undefined;
		let indice = indices.get(clave);
		if (!indice) {
			indice = new Map(datos.tiles.map((tile) => [(tile.tx * 1000) + tile.ty, tile]));
			indices.set(clave, indice);
		}
		return indice.get((tx * 1000) + ty);
	}

	/** Todas las diferencias guardadas, en el orden en que se descargaron. */
	export function todos(): ChunkSerializado[] {
		return [...chunks.values()];
	}

	/** Cuántos chunks hay guardados. */
	export function cantidad(): number {
		return chunks.size;
	}

	/** Olvida todo (lo llama `Mapa.reiniciar`, desde `reiniciarEstadoDePartida`). */
	export function reiniciar(): void {
		chunks.clear();
		indices.clear();
	}

}
