/**
 * La grilla del mapa (TAM-2 de `specs/archivo/02-interfaz-accesible.md`) y la celda bajo el puntero (MOUSE-5): se calcula a partir
 * de las coordenadas del puntero sobre el canvas, no con un evento por celda, así que funciona también en las celdas
 * negras y con cualquier tamaño de celda.
 */

/**
 * Cuántas columnas (`x`) y filas (`y`) muestra el mapa, sea cual sea la resolución: con un monitor más grande las
 * celdas son más grandes, no hay más. Impares, para que el jugador quede en la celda del centro.
 */
export const CELDAS_DEL_MAPA = Object.freeze({ x: 51, y: 35 });

/** El tamaño mínimo de una celda, en píxeles. */
const TAMAÑO_MINIMO = 2;

/** Cuánto mide cada celda (en píxeles, par) y dónde empieza la grilla dentro del canvas. */
export type Grilla = { tamaño: number; margenX: number; margenY: number };

/**
 * La grilla de `CELDAS_DEL_MAPA` en un mapa de `ancho × alto` píxeles: celdas cuadradas del mayor tamaño par con que
 * entra (al menos `TAMAÑO_MINIMO`, aunque no entre), centrada. Par, para que el centro del símbolo caiga en un píxel.
 */
export function ajustarGrilla(ancho: number, alto: number): Grilla {
	const entra = Math.min(ancho / CELDAS_DEL_MAPA.x, alto / CELDAS_DEL_MAPA.y);
	const tamaño = Math.max(TAMAÑO_MINIMO, Math.floor(entra / 2) * 2);
	return {
		tamaño,
		margenX: Math.floor((ancho - (tamaño * CELDAS_DEL_MAPA.x)) / 2),
		margenY: Math.floor((alto - (tamaño * CELDAS_DEL_MAPA.y)) / 2),
	};
}

/** Columna (`i`) y fila (`j`) de la celda que contiene el punto `x, y` (en píxeles del canvas), con celdas de `tamaño`. */
export function celdaEn(x: number, y: number, tamaño: number): { i: number; j: number } {
	return { i: Math.floor(x / tamaño), j: Math.floor(y / tamaño) };
}

/** La celda de la `grilla` que contiene el punto `x, y` (en píxeles del canvas), o `null` si cae en el margen. */
export function celdaEnLaGrilla(x: number, y: number, { tamaño, margenX, margenY }: Grilla): { i: number; j: number } | null {
	const celda = celdaEn(x - margenX, y - margenY, tamaño);
	const dentro = celda.i >= 0 && celda.j >= 0 && celda.i < CELDAS_DEL_MAPA.x && celda.j < CELDAS_DEL_MAPA.y;
	return dentro ? celda : null;
}

/**
 * Un punto del canvas tal como se ve (`x, y` desde su esquina, con el tamaño en pantalla `anchoVisible × altoVisible`)
 * en los píxeles del canvas (`ancho × alto`): el CSS puede estirarlo.
 */
export function posicionEnCanvas(
	x: number, y: number, anchoVisible: number, altoVisible: number, ancho: number, alto: number
): { x: number; y: number } {
	return {
		x: anchoVisible ? x * ancho / anchoVisible : x,
		y: altoVisible ? y * alto / altoVisible : y,
	};
}
