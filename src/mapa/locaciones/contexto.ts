import { PosicionLocal } from '../Posicion';

/**
 * Lo que recibe la fábrica de una locación (spec `specs/archivo/locaciones-procedurales.md`, LOCG-2): su centro (una copia: la puede
 * modificar) y su nivel, de 1 a `NIVEL_MAXIMO_DE_LOCACION`, con el que escala lo que pone.
 */
export type ContextoDeFabrica = { centro: PosicionLocal, nivel: number };

/** Una fábrica de locación: construye en el mapa con el `RNG` en curso (la secuencia de su región). */
export type Fabrica = (contexto: ContextoDeFabrica) => void;
