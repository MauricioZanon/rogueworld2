import { obtenerGlobal, PosicionLocal } from './Posicion';

export type Direccion = {
	readonly x: -1 | 0 | 1,
	readonly y: -1 | 0 | 1;
};

export const NOROESTE: Direccion = Object.freeze({ x: -1, y: -1 });
export const NORTE: Direccion = Object.freeze({ x: 0, y: -1 });
export const NORESTE: Direccion = Object.freeze({ x: 1, y: -1 });
export const OESTE: Direccion = Object.freeze({ x: -1, y: 0 });
export const ESTE: Direccion = Object.freeze({ x: 1, y: 0 });
export const SUDOESTE: Direccion = Object.freeze({ x: -1, y: 1 });
export const SUR: Direccion = Object.freeze({ x: 0, y: 1 });
export const SUDESTE: Direccion = Object.freeze({ x: 1, y: 1 });

/** Las 8 direcciones en sentido horario, empezando por el norte. */
const SENTIDO_HORARIO: readonly Direccion[] = [NORTE, NORESTE, ESTE, SUDESTE, SUR, SUDOESTE, OESTE, NOROESTE];

export namespace Direcciones {

	/** Las 8 direcciones, en sentido horario empezando por el norte. */
	export const TODAS = SENTIDO_HORARIO;

	/** Devuelve la constante exportada con esos `x`/`y`, o `null` si no corresponden a ninguna (por ejemplo `{x: 0, y: 0}`). */
	export function buscar(x: number, y: number): Direccion | null {
		return SENTIDO_HORARIO.find((direccion) => direccion.x === x && direccion.y === y) ?? null;
	}

	/** Rota en octavos de vuelta. Acepta cualquier objeto `{x, y}` válido y devuelve siempre una constante. */
	export function rotarEnSentidoHorario(direccion: Direccion, repeticiones = 1): Direccion {
		return rotar(direccion, repeticiones);
	}

	/** Rota en octavos de vuelta. Acepta cualquier objeto `{x, y}` válido y devuelve siempre una constante. */
	export function rotarEnSentidoAntihorario(direccion: Direccion, repeticiones = 1): Direccion {
		return rotar(direccion, -repeticiones);
	}

	/**
	 * Dirección (una de las 8 constantes) en la que hay que moverse para ir de `pos1` hacia `pos2`,
	 * o `null` si están en el mismo tile. No tiene en cuenta el nivel (`cz`).
	 */
	export function obtenerDireccionDesde(pos1: PosicionLocal, pos2: PosicionLocal): Direccion | null {
		const global1 = obtenerGlobal(pos1);
		const global2 = obtenerGlobal(pos2);
		return buscar(Math.sign(global2.x - global1.x), Math.sign(global2.y - global1.y));
	}

	function rotar(direccion: Direccion, octavos: number): Direccion {
		const indice = SENTIDO_HORARIO.indexOf(buscar(direccion.x, direccion.y));
		if (indice < 0) {
			throw new Error(`Dirección inválida: ${ JSON.stringify(direccion) }`);
		}
		const cantidad = SENTIDO_HORARIO.length;
		return SENTIDO_HORARIO[(((indice + octavos) % cantidad) + cantidad) % cantidad];
	}

}
