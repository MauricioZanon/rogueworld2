import chroma, { Scale } from 'chroma-js';

/** El color de fondo de un terreno varía entre 0 % y este valor (excluido) hacia el color de su símbolo. */
export const VARIACION_MAXIMA_FONDO = 0.14;

/** Una escala por par de colores: crearla para cada tile era casi la mitad del costo de generar un chunk. */
const escalas = new Map<string, Scale>();

/** El color a `proporcion` (de 0 a 1) del camino entre `desde` y `hacia`, en formato `#rrggbbaa`. */
export function mezclarColores(desde: string, hacia: string, proporcion: number): string {
	const clave = `${ desde }|${ hacia }`;
	let escala = escalas.get(clave);
	if (!escala) {
		escala = chroma.scale([desde, hacia]);
		escalas.set(clave, escala);
	}
	return escala(proporcion).hex('rgba');
}
