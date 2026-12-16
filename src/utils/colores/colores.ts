import chroma, { Scale } from 'chroma-js';

/** El color de fondo de un terreno varía entre 0 % y este valor (excluido) hacia el color de su símbolo. */
export const VARIACION_MAXIMA_FONDO = 0.14;

/** Cuánto del color del símbolo de un piso se conserva: el resto es su fondo, así lo que hay encima se destaca. */
export const INTENSIDAD_DEL_PISO = 0.5;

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

/** Los colores ya atenuados: se piden cada vez que cambia lo que se ve en un tile. */
const atenuados = new Map<string, string>();

/** El color del símbolo de un piso, acercado a su fondo (`INTENSIDAD_DEL_PISO`), en formato `#rrggbb`: la vista le agrega la opacidad. */
export function atenuarSimbolo(colorSimbolo: string, colorFondo: string): string {
	const clave = `${ colorFondo }|${ colorSimbolo }`;
	let color = atenuados.get(clave);
	if (!color) {
		color = mezclarColores(colorFondo, colorSimbolo, INTENSIDAD_DEL_PISO).slice(0, '#rrggbb'.length);
		atenuados.set(clave, color);
	}
	return color;
}
