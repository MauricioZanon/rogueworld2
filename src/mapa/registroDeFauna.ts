import { ChunkPos, toString } from './Posicion';

/**
 * Los chunks de la superficie que ya tienen su fauna (spec `specs/archivo/18-fauna-y-caza.md`, FAUM-2), en el orden en que se
 * poblaron: no se vuelven a poblar, ni al cargar la partida. Solo guarda el estado: la lógica está en
 * `mapa/fauna/Fauna.ts`. Sin dependencias, para que `Mapa.reiniciar` lo vacíe sin ciclos.
 */
export namespace RegistroDeFauna {

	const poblados = new Map<string, ChunkPos>();

	export function estaPoblado(chunk: ChunkPos): boolean {
		return poblados.has(toString(chunk));
	}

	export function marcar({ cx, cy, cz }: ChunkPos): void {
		poblados.set(toString({ cx, cy, cz }), { cx, cy, cz });
	}

	/** Los chunks poblados, en orden, como copias. */
	export function todos(): ChunkPos[] {
		return [...poblados.values()].map((chunk) => ({ ...chunk }));
	}

	export function reiniciar(): void {
		poblados.clear();
	}

}
