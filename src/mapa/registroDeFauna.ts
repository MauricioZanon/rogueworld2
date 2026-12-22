import { ChunkPos, toString } from './Posicion';

/** Un chunk poblado y, si ya se le calculó la cría, la fecha hasta la que se calculó (RNF-2 de `specs/archivo/53-renovacion-del-mundo.md`). */
export type ChunkPoblado = ChunkPos & { criaEn?: number };

/**
 * Los chunks de la superficie que ya tienen su fauna (spec `specs/archivo/18-fauna-y-caza.md`, FAUM-2), en el orden en que se
 * poblaron: no se vuelven a poblar, ni al cargar la partida. De cada uno, hasta qué fecha se calculó la cría de su grupo (`criaEn`,
 * spec `specs/archivo/53-renovacion-del-mundo.md`, RNF-2). Solo guarda el estado: la lógica está en `mapa/fauna/Fauna.ts`. Sin
 * dependencias, para que `Mapa.reiniciar` lo vacíe sin ciclos.
 */
export namespace RegistroDeFauna {

	const poblados = new Map<string, ChunkPoblado>();

	export function estaPoblado(chunk: ChunkPos): boolean {
		return poblados.has(toString(chunk));
	}

	/** Lo marca poblado, con la fecha de la cría si se sabe (sin ella, la pone la próxima cría). */
	export function marcar({ cx, cy, cz }: ChunkPos, fecha?: number): void {
		poblados.set(toString({ cx, cy, cz }), fecha === undefined ? { cx, cy, cz } : { cx, cy, cz, criaEn: fecha });
	}

	/** Hasta qué fecha se calculó la cría del chunk (RNF-2), o `undefined`. */
	export function criaEn(chunk: ChunkPos): number | undefined {
		return poblados.get(toString(chunk))?.criaEn;
	}

	/** Anota hasta qué fecha se calculó la cría de un chunk poblado. */
	export function fijarCria(chunk: ChunkPos, fecha: number): void {
		const poblado = poblados.get(toString(chunk));
		if (poblado) poblado.criaEn = fecha;
	}

	/** Los chunks poblados, en orden, como copias. */
	export function todos(): ChunkPoblado[] {
		return [...poblados.values()].map((chunk) => ({ ...chunk }));
	}

	export function reiniciar(): void {
		poblados.clear();
	}

}
