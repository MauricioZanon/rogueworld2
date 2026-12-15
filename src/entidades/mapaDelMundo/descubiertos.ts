import type { ChunkPos } from '../../mapa/Posicion';
import type Entidad from '../Entidad';

/**
 * Los chunks de la superficie que el jugador descubrió en el mapa del mundo aunque no los haya visto: los que estuvieron
 * a `RADIO_DESCUBIERTO` o menos del suyo. El mapa los dibuja con su bioma; para viajar hay que haberlos explorado (ver
 * `conocimiento.ts`). Sin imports de valores: lo usa el FOV, y así no arma ciclos.
 */

/** A cuántos chunks del suyo (en círculo, redondeado a medio chunk, como la luz) descubre el jugador el mapa. */
export const RADIO_DESCUBIERTO = 5;

/** La clave de un chunk en un nivel: `3,-1`. */
export function claveDeChunk({ cx, cy }: Pick<ChunkPos, 'cx' | 'cy'>): string {
	return `${ cx },${ cy }`;
}

/** Descubre los chunks de la superficie alrededor del actor. Bajo tierra no descubre nada. No genera chunks. */
export function descubrirAlrededor(actor: Entidad): void {
	const posicion = actor.posicion;
	if (!posicion || posicion.cz !== 0) return;
	actor.chunksDescubiertos ??= new Set();
	const limite = (RADIO_DESCUBIERTO + 0.5) ** 2;
	for (let dx = -RADIO_DESCUBIERTO; dx <= RADIO_DESCUBIERTO; dx++) {
		for (let dy = -RADIO_DESCUBIERTO; dy <= RADIO_DESCUBIERTO; dy++) {
			if ((dx * dx) + (dy * dy) <= limite) actor.chunksDescubiertos.add(claveDeChunk({ cx: posicion.cx + dx, cy: posicion.cy + dy }));
		}
	}
}

/** Si el actor descubrió el chunk (solo los de la superficie). */
export function estaDescubierto(actor: Entidad, chunk: ChunkPos): boolean {
	return chunk.cz === 0 && !!actor.chunksDescubiertos?.has(claveDeChunk(chunk));
}
