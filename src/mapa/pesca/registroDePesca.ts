import { ChunkPos, toString } from '../Posicion';

/** Los peces que quedaban en un chunk en esa fecha (los ms de juego desde los que se cuenta lo que vuelve). */
export type ChunkPescado = ChunkPos & { quedan: number; desde: number };

/**
 * Los chunks donde se pescó y que todavía no se recuperaron (PEZ-3 de `specs/archivo/67-pesca-y-botes.md`), en el orden en que se pescó por primera vez.
 * Solo guarda el estado: la lógica está en `mapa/pesca/pesca.ts`. Sin dependencias, para que `Mapa.reiniciar` lo vacíe sin ciclos.
 */
export namespace RegistroDePesca {

	const pescados = new Map<string, ChunkPescado>();

	export function obtener(chunk: ChunkPos): Readonly<ChunkPescado> | undefined {
		return pescados.get(toString(chunk));
	}

	export function fijar({ cx, cy, cz }: ChunkPos, quedan: number, desde: number): void {
		pescados.set(toString({ cx, cy, cz }), { cx, cy, cz, quedan, desde });
	}

	/** El chunk volvió a tener todos sus peces. */
	export function olvidar(chunk: ChunkPos): void {
		pescados.delete(toString(chunk));
	}

	/** Los chunks pescados, en orden, como copias. */
	export function todos(): ChunkPescado[] {
		return [...pescados.values()].map((chunk) => ({ ...chunk }));
	}

	export function reiniciar(): void {
		pescados.clear();
	}

}
