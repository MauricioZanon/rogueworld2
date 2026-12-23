import { diasSobrevividos, Tiempo } from '../utils/tiempo/Tiempo';
import type { ChunkPos } from './Posicion';

/**
 * El nivel del mundo en un lugar (spec `specs/archivo/57-niveles-del-mundo.md`, NVM-1): qué tan peligroso es y qué tan bueno es lo que se
 * encuentra. Suma la distancia al inicio, la profundidad y el tiempo. Sin dependencias del mapa ni de los datos: lo usan los esquemas.
 */

export const NIVEL_MAXIMO = 8;
/** Cada cuántos chunks del inicio sube un nivel. */
export const CHUNKS_POR_NIVEL = 6;
/** Cada cuántos días sobrevividos sube un nivel lo que falta explorar (AMT-1 de `specs/archivo/58-amenaza-creciente.md`). */
export const DIAS_POR_NIVEL_DE_AMENAZA = 30;
/** Lo más que suma el tiempo. */
export const NIVEL_MAXIMO_POR_TIEMPO = 3;

/** A cuántos chunks del 0,0 está (Chebyshev, en x e y). */
export function distanciaAlInicio({ cx, cy }: Pick<ChunkPos, 'cx' | 'cy'>): number {
	return Math.max(Math.abs(cx), Math.abs(cy));
}

/** El nivel en la superficie a esa distancia del inicio, en chunks: de 1 a `NIVEL_MAXIMO`. */
export function nivelPorDistancia(distancia: number): number {
	return limitar(1 + Math.floor(distancia / CHUNKS_POR_NIVEL));
}

/** Lo que suma el subsuelo: el primer nivel, nada; cada uno más abajo, 1. */
export function nivelPorProfundidad(cz: number): number {
	return Math.max(0, cz - 1);
}

/** Lo que suma el tiempo que pasó desde el comienzo de la partida (en ms): de 0 a `NIVEL_MAXIMO_POR_TIEMPO`. */
export function nivelPorTiempo(transcurrido: number): number {
	return Math.min(NIVEL_MAXIMO_POR_TIEMPO, Math.floor(diasSobrevividos(transcurrido) / DIAS_POR_NIVEL_DE_AMENAZA));
}

/**
 * El nivel del mundo en ese chunk (o en el de esa posición) en ese momento: de 1 a `NIVEL_MAXIMO`. Lo que ya se generó tiene el de su
 * fecha, no el de ahora: el de una locación construida lo guarda `RegionesConstruidas`, y el de un chunk poblado sale de su fecha (`RegistroDeFauna.pobladoEn`).
 */
export function nivelDelMundo(posicion: ChunkPos, transcurrido = Tiempo.obtenerTranscurrido()): number {
	return limitar(nivelPorDistancia(distanciaAlInicio(posicion)) + nivelPorProfundidad(posicion.cz) + nivelPorTiempo(transcurrido));
}

/** Un nivel entre 1 y `NIVEL_MAXIMO`. */
export function limitar(nivel: number): number {
	return Math.min(NIVEL_MAXIMO, Math.max(1, nivel));
}

/** El peligro de un nivel, en una palabra para el jugador (NVU-1): dos niveles cada una. */
export const PELIGROS = ['low', 'moderate', 'high', 'deadly'] as const;
export type Peligro = typeof PELIGROS[number];

export function peligroDelNivel(nivel: number): Peligro {
	return PELIGROS[Math.floor((limitar(nivel) - 1) / 2)];
}
