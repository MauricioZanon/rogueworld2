import type { ChunkPos } from '../../mapa/Posicion';
import type Entidad from '../Entidad';

/**
 * Las notas del jugador en el mapa del mundo (spec `specs/archivo/33-mapa-del-mundo.md`, MAPN-1): a lo sumo una por chunk, con un texto corto.
 * Son estado del actor (`actor.notas`, se guardan). Escribirlas no consume el turno.
 */

/** Una nota: el chunk y lo que dice. */
export type NotaDelMapa = { cx: number, cy: number, cz: number, texto: string };

/** Hasta cuántas letras tiene una nota: lo que pase, se corta. */
export const MAXIMO_DE_LETRAS_DE_NOTA = 60;

function esDelChunk(nota: NotaDelMapa, { cx, cy, cz }: ChunkPos): boolean {
	return nota.cx === cx && nota.cy === cy && nota.cz === cz;
}

/** Lo que dice la nota del chunk, o `null` si no tiene. */
export function notaEn(actor: Entidad, chunk: ChunkPos): string | null {
	return actor.notas?.find((nota) => esDelChunk(nota, chunk))?.texto ?? null;
}

/**
 * Escribe la nota del chunk (reemplaza la que hubiera), sin los espacios de los extremos y cortada en
 * `MAXIMO_DE_LETRAS_DE_NOTA`. Un texto vacío la borra.
 */
export function escribirNota(actor: Entidad, chunk: ChunkPos, texto: string): void {
	const limpio = texto.trim().slice(0, MAXIMO_DE_LETRAS_DE_NOTA).trim();
	if (!limpio) {
		borrarNota(actor, chunk);
		return;
	}
	const { cx, cy, cz } = chunk;
	const notas = actor.notas ?? [];
	const existente = notas.find((nota) => esDelChunk(nota, chunk));
	if (existente) {
		existente.texto = limpio;
	} else {
		notas.push({ cx, cy, cz, texto: limpio });
	}
	actor.notas = notas;
}

/** Borra la nota del chunk, si tiene. */
export function borrarNota(actor: Entidad, chunk: ChunkPos): void {
	if (!actor.notas) return;
	actor.notas = actor.notas.filter((nota) => !esDelChunk(nota, chunk));
}
