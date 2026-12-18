import type Tile from './Tile';

/** Un fuego que arde: cuánto le queda, en milisegundos de juego. */
export type FuegoActivo = { restante: number };

/**
 * Los fuegos que arden, en el orden en que se prendieron, y el tiempo acumulado desde el último pulso (spec
 * `specs/archivo/16-luz-y-fuego.md`, FUE-1). Solo guarda el estado: la lógica está en `entidades/fuego/Fuego.ts`. No tiene
 * dependencias, para que `Mapa.reiniciar` lo vacíe sin ciclos (los fuegos son de los tiles que se descartan).
 */
export namespace RegistroDeFuegos {

	const fuegos = new Map<Tile, FuegoActivo>();
	let acumulado = 0;

	/** Los fuegos, por tile, en el orden en que se prendieron. */
	export function obtener(): Map<Tile, FuegoActivo> {
		return fuegos;
	}

	/** Los milisegundos que pasaron desde el último pulso. */
	export function obtenerAcumulado(): number {
		return acumulado;
	}

	export function fijarAcumulado(valor: number): void {
		acumulado = valor;
	}

	export function reiniciar(): void {
		fuegos.clear();
		acumulado = 0;
	}

}
