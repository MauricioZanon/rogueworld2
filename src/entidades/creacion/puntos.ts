import { ATRIBUTOS, Atributo } from '../stats/tipos';

/**
 * Los puntos de la creación de personaje (spec `specs/archivo/28-creacion-de-personaje.md`, CRC-1): un solo fondo para los traits y los
 * atributos. Sin dependencias: lo importan las reglas de los traits (`traits/eleccion.ts`) y las de la creación.
 */

/** Los puntos con que se empieza: los traits positivos y los atributos subidos los gastan; los defectos y los bajados los suman. */
export const PUNTOS_DE_CREACION = 6;
/** Lo más que se puede bajar un atributo de su base. */
export const MINIMO_DE_ATRIBUTO = -3;
/** Lo más que se puede subir un atributo de su base. */
export const MAXIMO_DE_ATRIBUTO = 4;
/** Hasta dónde subir cuesta 1 punto por punto: después, 2. */
export const SUBIDA_BARATA = 2;
/** Lo más que pueden dar los atributos bajados, en total. */
export const MAXIMO_DE_PUNTOS_POR_BAJAR_ATRIBUTOS = 4;

/** Los atributos elegidos: la diferencia con la base de cada uno (sin el atributo, 0). */
export type AtributosElegidos = Readonly<Partial<Record<Atributo, number>>>;

/** Lo que cuesta llevar un atributo a esa diferencia con su base: 1 por punto hasta +2, 2 por punto después, −1 por punto abajo. */
export function costoDeAtributo(diferencia: number): number {
	if (diferencia <= 0) return diferencia;
	return Math.min(diferencia, SUBIDA_BARATA) + (2 * Math.max(0, diferencia - SUBIDA_BARATA));
}

/** Lo que cuestan todos los atributos elegidos (negativo si dan más de lo que cuestan). */
export function costoDeAtributos(atributos: AtributosElegidos = {}): number {
	return ATRIBUTOS.reduce((total, stat) => total + costoDeAtributo(atributos[stat] ?? 0), 0);
}

/** Lo que dan los atributos bajados. */
export function puntosPorBajarAtributos(atributos: AtributosElegidos = {}): number {
	return ATRIBUTOS.reduce((total, stat) => total + Math.max(0, -(atributos[stat] ?? 0)), 0);
}
