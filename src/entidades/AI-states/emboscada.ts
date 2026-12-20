import Mapa from '../../mapa/Mapa';
import { distanciaEntre } from '../../mapa/Posicion';
import Tile from '../../mapa/Tile';
import { EventManager } from '../../utils/event-manager/eventManager';
import { Eventos } from '../../utils/eventos/Eventos';
import RNG from '../../utils/RNG/RNG';
import { duerme } from '../actividades/durmiendo';
import { anotar } from '../enciclopedia/conocimiento';
import type Entidad from '../Entidad';
import { Stats } from '../stats/stats';

/**
 * Los emboscadores (spec `specs/archivo/51-ia-tactica.md`, punto 4): el sigilo de los NPC. Uno con `aiComp.emboscada` empieza oculto
 * (`aiComp.oculto`): el jugador no lo ve aunque vea su tile, hasta que lo descubre o lo atacan por sorpresa. Los demás NPC sí lo ven. El turno
 * del que espera está en `emboscar.ts`; acá, sin dependencias de `Acciones`, lo que usan los golpes, la visión y el `EventManager`.
 */

/** A cuántos tiles o menos puede el jugador descubrir a un emboscador. */
export const DISTANCIA_DE_EMBOSCADA = 3;
/** La chance de descubrirlo cada turno, en %, con la `percepcion` del jugador igual a su `sigilo`: cada punto de diferencia la cambia en 1. */
export const CHANCE_DE_DESCUBRIRLO = 50;
export const CHANCE_MINIMA_DE_DESCUBRIRLO = 5;
export const CHANCE_MAXIMA_DE_DESCUBRIRLO = 95;

/**
 * Cómo dejó de estar oculto: el jugador lo vio (`visto`) o se lo chocó (`pisado`), él atacó (`ataque`), lo lastimaron (`daño`) o lo
 * ilumina una luz en su tile (`luz`).
 */
export type ComoSeRevela = 'visto' | 'pisado' | 'ataque' | 'daño' | 'luz';

export function estaOculto(actor: Entidad | null | undefined): boolean {
	return !!actor?.aiComp?.oculto;
}

/** El actor del tile, si el observador lo puede ver ahí: el jugador no ve a uno oculto (IAE-1). No mira si ve el tile. */
export function actorQueVe(observador: Entidad, tile: Tile): Entidad | null {
	return (observador.flags.has('JUGADOR') ? tile.actorVisible : tile.actor) ?? null;
}

/** El actor deja de estar oculto, si lo estaba: se dibuja, el jugador que lo ve lo anota en la enciclopedia, y avisa con `revelado`. */
export function revelar(actor: Entidad, como: ComoSeRevela): void {
	if (!estaOculto(actor)) return;
	actor.aiComp.oculto = false;
	if (actor.posicion) {
		const tile = Mapa.obtenerTile(actor.posicion);
		// Asignarlo de nuevo recalcula lo que se dibuja en el tile.
		if (tile.actor === actor) tile.actor = actor;
		const jugador = EventManager.obtenerJugador();
		if (jugador?.visionComp?.tilesVisibles?.has(tile)) anotar(jugador, 'criaturas', actor.id);
	}
	Eventos.emitir('revelado', { actor, como });
}

/** La chance del jugador de descubrir al emboscador en un turno (IAE-2), en %. */
export function chanceDeDescubrirlo(jugador: Entidad, emboscador: Entidad): number {
	const chance = CHANCE_DE_DESCUBRIRLO + Stats.valor(jugador, 'percepcion') - Stats.valor(emboscador, 'sigilo');
	return Math.max(CHANCE_MINIMA_DE_DESCUBRIRLO, Math.min(CHANCE_MAXIMA_DE_DESCUBRIRLO, chance));
}

/** Si hay una luz en el tile mismo (una fogata, una antorcha encendida en el suelo): ahí no se esconde nadie. Que una lo alcance no basta. */
export function hayLuzEn(tile: Tile): boolean {
	return !!tile.feature?.luzComp || tile.items.some((item) => item.encendida);
}

/**
 * Al terminar cada turno del jugador (IAE-2; lo llama el `EventManager`): por cada emboscador oculto a `DISTANCIA_DE_EMBOSCADA` o menos cuyo
 * tile ve, tira por descubrirlo. Dormido no mira. Solo usa el `RNG` si hay alguno.
 */
export function buscarEmboscadas(jugador: Entidad): void {
	const visibles = jugador.visionComp?.tilesVisibles;
	if (!jugador.posicion || !visibles || duerme(jugador)) return;
	EventManager.obtenerCola()
		.filter((otro) => estaOculto(otro) && otro.posicion && distanciaEntre(jugador.posicion, otro.posicion) <= DISTANCIA_DE_EMBOSCADA
			&& visibles.has(Mapa.obtenerTile(otro.posicion)))
		.forEach((otro) => {
			if (RNG.getRandom() * 100 < chanceDeDescubrirlo(jugador, otro)) revelar(otro, 'visto');
		});
}
