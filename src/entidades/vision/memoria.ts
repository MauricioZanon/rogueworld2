import { TAMAÑO_CHUNK } from '../../mapa/Chunk';
import type { RegionPos } from '../../mapa/locaciones/regiones';
import { ChunkPos, PosicionLocal, toString } from '../../mapa/Posicion';
import type Tile from '../../mapa/Tile';
import { Tiempo } from '../../utils/tiempo/Tiempo';

/**
 * La memoria del FOV (spec `specs/archivo/52-partidas-largas.md`, punto 2): lo que el actor recuerda de cada tile que vio, por
 * posición y no por `Tile`, así que no depende de que el chunk esté cargado: un chunk que se descarga y se vuelve a generar
 * sigue recordado, y la memoria no retiene los tiles descargados. Por chunk, también cuándo vio algo de él por última vez
 * (lo que usa `resumirMemoria`).
 */

/** Pasados estos días sin ver nada de un chunk explorado, su memoria se resume (PLE-2). */
export const DIAS_PARA_RESUMIR_MEMORIA = 30;

/** Un tile o una posición: la memoria acepta los dos. */
export type LugarRecordado = Tile | PosicionLocal;

/** Lo que el actor recuerda de un chunk: el símbolo de cada tile (por `tx * TAMAÑO_CHUNK + ty`) y cuándo lo vio. */
type MemoriaDeChunk = {
	readonly posicion: ChunkPos,
	readonly simbolos: (string | undefined)[],
	cantidad: number,
	/** Los milisegundos de juego (`Tiempo.obtenerTranscurrido`) de la última vez que vio algo del chunk. */
	visto: number,
};

/** Un chunk de la memoria, guardado (PLE-4): `simbolos` tiene uno por tile (`''`, uno que no vio), sin los del final que no vio. */
export type ChunkRecordado = ChunkPos & { visto: number, simbolos: string[] };

function posicionDe(lugar: LugarRecordado): PosicionLocal {
	return (lugar as Tile).posicion ?? (lugar as PosicionLocal);
}

function indiceDe({ tx, ty }: PosicionLocal): number {
	return (tx * TAMAÑO_CHUNK) + ty;
}

export class MemoriaDeTiles {

	private readonly chunks = new Map<string, MemoriaDeChunk>();
	private cantidadTotal = 0;

	/** Con lo que se le da, como un `Map`: lo vio ahora. */
	public constructor(recordados: Iterable<[LugarRecordado, string]> = []) {
		for (const [lugar, simbolo] of recordados) this.set(lugar, simbolo);
	}

	/** Cuántos tiles recuerda. */
	public get size(): number {
		return this.cantidadTotal;
	}

	public has(lugar: LugarRecordado): boolean {
		return this.get(lugar) !== undefined;
	}

	/** El símbolo que recuerda del tile, o `undefined` si nunca lo vio. */
	public get(lugar: LugarRecordado): string | undefined {
		const posicion = posicionDe(lugar);
		return this.chunks.get(toString(posicion))?.simbolos[indiceDe(posicion)];
	}

	/**
	 * Recuerda el tile con ese símbolo, visto en ese momento (por defecto, ahora): el chunk queda visto entonces, si es
	 * más tarde que la última vez.
	 */
	public set(lugar: LugarRecordado, simbolo: string, momento = Tiempo.obtenerTranscurrido()): this {
		const posicion = posicionDe(lugar);
		const clave = toString(posicion);
		let chunk = this.chunks.get(clave);
		if (!chunk) {
			const { cx, cy, cz } = posicion;
			chunk = { posicion: { cx, cy, cz }, simbolos: [], cantidad: 0, visto: momento };
			this.chunks.set(clave, chunk);
		}
		const indice = indiceDe(posicion);
		if (chunk.simbolos[indice] === undefined) {
			chunk.cantidad++;
			this.cantidadTotal++;
		}
		chunk.simbolos[indice] = simbolo;
		chunk.visto = Math.max(chunk.visto, momento);
		return this;
	}

	/** Olvida el tile. Devuelve si lo recordaba. */
	public delete(lugar: LugarRecordado): boolean {
		const posicion = posicionDe(lugar);
		const clave = toString(posicion);
		const chunk = this.chunks.get(clave);
		const indice = indiceDe(posicion);
		if (chunk?.simbolos[indice] === undefined) return false;
		chunk.simbolos[indice] = undefined;
		chunk.cantidad--;
		this.cantidadTotal--;
		if (chunk.cantidad === 0) this.chunks.delete(clave);
		return true;
	}

	/** Cada tile recordado, con su posición, por chunk (en el orden en que vio cada uno por primera vez). */
	public forEach(accion: (simbolo: string, posicion: PosicionLocal) => void): void {
		this.chunks.forEach(({ posicion: { cx, cy, cz }, simbolos }) => {
			simbolos.forEach((simbolo, indice) => {
				if (simbolo === undefined) return;
				accion(simbolo, { cx, cy, cz, tx: Math.floor(indice / TAMAÑO_CHUNK), ty: indice % TAMAÑO_CHUNK });
			});
		});
	}

	/** Si recuerda algún tile del chunk. */
	public recuerdaElChunk(chunk: ChunkPos): boolean {
		return this.chunks.has(toString(chunk));
	}

	/** Si recuerda ese símbolo en algún tile del chunk. */
	public recuerdaElSimbolo(chunk: ChunkPos, simbolo: string): boolean {
		return !!this.chunks.get(toString(chunk))?.simbolos.includes(simbolo);
	}

	/** Los chunks de los que recuerda algo: su posición, cuántos tiles y cuándo vio algo de él por última vez. */
	public chunksRecordados(): { posicion: ChunkPos, cantidad: number, visto: number }[] {
		return [...this.chunks.values()].map(({ posicion, cantidad, visto }) => ({ posicion: { ...posicion }, cantidad, visto }));
	}

	/** Olvida todo lo del chunk (al resumirlo). */
	public olvidarChunk(chunk: ChunkPos): void {
		const clave = toString(chunk);
		const recordado = this.chunks.get(clave);
		if (!recordado) return;
		this.cantidadTotal -= recordado.cantidad;
		this.chunks.delete(clave);
	}

	/** Para guardarla (PLE-4): un elemento por chunk, en orden. */
	public serializar(): ChunkRecordado[] {
		return [...this.chunks.values()].map(({ posicion, simbolos, visto }) => {
			const lista = Array.from({ length: simbolos.length }, (_, indice) => simbolos[indice] ?? '');
			while (lista.length && lista[lista.length - 1] === '') lista.pop();
			return { ...posicion, visto, simbolos: lista };
		});
	}

	/** La reconstruye de lo guardado, sin generar ningún chunk. */
	public static deserializar(datos: ChunkRecordado[]): MemoriaDeTiles {
		const memoria = new MemoriaDeTiles();
		for (const { cx, cy, cz, visto, simbolos } of datos) {
			simbolos.forEach((simbolo, indice) => {
				if (!simbolo) return;
				memoria.set({ cx, cy, cz, tx: Math.floor(indice / TAMAÑO_CHUNK), ty: indice % TAMAÑO_CHUNK }, simbolo, visto);
			});
		}
		return memoria;
	}

}

/** Las escaleras que alguien encontró en un chunk (SUU-2 de `specs/archivo/63-subsuelo-profundo.md`): sin el campo, no vio ninguna. */
export type EscalerasVistas = { bajada?: true, subida?: true };

/** Un chunk resumido (PLE-2): se sabe que está explorado, cuántos tiles recordaba y si había visto una escalera, pero no qué había en cada uno. */
export type ChunkResumido = ChunkPos & EscalerasVistas & { tiles: number };

/**
 * Lo que queda de la memoria resumida (PLE-2, PLE-3): los chunks explorados de los que ya no recuerda cada tile, por
 * `toString`, y las regiones cuya locación visitó (por `claveDeRegion`), que siguen visitadas aunque olvide sus tiles.
 */
export type ResumenDeMemoria = {
	chunks: Map<string, ChunkResumido>,
	visitadas: Map<string, RegionPos>,
};

export function resumenVacio(): ResumenDeMemoria {
	return { chunks: new Map(), visitadas: new Map() };
}
