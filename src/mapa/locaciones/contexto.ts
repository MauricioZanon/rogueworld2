import { PosicionLocal } from '../Posicion';
import type { Estructura } from './estructura';

/**
 * Lo que recibe la fábrica de una locación (spec `specs/archivo/30-locaciones-procedurales.md`, LOCG-2): su centro (una copia: la puede
 * modificar) su nivel, de 1 a `NIVEL_MAXIMO_DE_LOCACION`, con el que escala lo que pone, y
 * la facción de sus enemigos y la tabla de sus contenedores, las de su tipo (NVF-4 de `specs/archivo/57-niveles-del-mundo.md`; si no vienen, las de la fábrica).
 */
export type ContextoDeFabrica = {
	centro: PosicionLocal,
	nivel: number,
	/** Multiplica los grupos de enemigos que pone la fábrica (VARE-4 de `specs/archivo/47-variantes-de-locaciones.md`): por defecto, 1. */
	factor?: number,
	faccion?: string,
	botin?: string,
};

/** Esa cantidad de grupos de enemigos, por el factor del contexto, hacia arriba: la mitad de tres son dos. */
export function conFactor(cantidad: number, { factor = 1 }: Pick<ContextoDeFabrica, 'factor'>): number {
	return Math.ceil(cantidad * factor);
}

/**
 * Una fábrica de locación: construye en el mapa con el `RNG` en curso (la secuencia de su región). Las de `FABRICAS_CON_VARIANTES`
 * devuelven lo que construyeron, para los cambios de la variante; las demás, nada.
 */
export type Fabrica = (contexto: ContextoDeFabrica) => Estructura | void;
