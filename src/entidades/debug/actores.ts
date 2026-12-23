import { TAMAÑO_CHUNK } from '../../mapa/Chunk';
import Mapa from '../../mapa/Mapa';
import { PosicionLocal } from '../../mapa/Posicion';
import { IdEntidad } from '../../types/types';
import { EventManager } from '../../utils/event-manager/eventManager';
import { Eventos } from '../../utils/eventos/Eventos';
import Morir, { comoJefe } from '../acciones/Morir';
import type Actor from '../Actor';
import { Estado } from '../componentes/AIComp';
import Definiciones from '../Definiciones';
import type Entidad from '../Entidad';
import EntidadFactory from '../EntidadFactory';
import { enemigosVisibles } from '../vigilancia';
import { REPUTACION_MAXIMA, REPUTACION_MINIMA, cambiarReputacion, reputacionCon } from '../reputacion';
import { Tipo } from '../Tipos';

/**
 * Los actores desde el menú de debug (punto 5 de `specs/archivo/menu-de-debug.md`): crearlos, matarlos, quitarlos, cambiarles la IA y
 * la reputación del jugador. Matar avisa como en el juego.
 */

/** La causa de la muerte de quien mata el debug (DBGA-2). */
export const CAUSA_DEBUG = 'debug';
/** Los estados de la IA que se le pueden poner a un actor (DBGA-2): los de `AIComp`. */
export const ESTADOS_DE_DEBUG: readonly Estado[] = ['idle', 'combat', 'searching', 'flee'];
/** El rango de la reputación que se puede elegir (DBGA-4): el de `reputacion.ts`. */
export { REPUTACION_MAXIMA, REPUTACION_MINIMA };

/** Las definiciones de los actores que se pueden crear (todos menos el jugador), por nombre. */
export function definicionesDeActores(): Entidad[] {
	return Definiciones.todas()
		.filter((definicion) => definicion.tipo === Tipo.ACTOR && !definicion.flags.has('JUGADOR'))
		.sort((a, b) => a.nombreComp.nombre.localeCompare(b.nombreComp.nombre));
}

/**
 * Crea el actor en ese tile o en el libre más cercano para él (DBGA-1). Con IA, entra a la cola (`crearEntidad`) y, si
 * quedó fuera de la zona activa, se duerme como cualquier otro. Una montura (el caballo, la mula: spec `specs/archivo/43-monturas-y-carros.md`) es del
 * jugador, si hay uno: se puede montar sin comprarla. Devuelve el actor, o `null` si no hay un tile libre cerca.
 */
export function crearActor(id: string, destino: PosicionLocal): Actor | null {
	const actor = EntidadFactory.crearEntidad(id as IdEntidad);
	const jugador = EventManager.obtenerJugador() as Actor | null;
	if (actor.montura && jugador) actor.dueño = jugador.idInstancia;
	const tile = Mapa.buscarTileLibreCercano(destino, TAMAÑO_CHUNK, () => true, actor);
	if (!tile) {
		if (actor.aiComp) EventManager.quitar(actor);
		return null;
	}
	tile.actor = actor;
	if (actor.aiComp) EventManager.actualizarCercania();
	return actor;
}

/** Lo mata como en el juego (DBGA-2): deja su cadáver y lo que llevaba, y emite `muerte` con la causa `debug`. */
export function matar(actor: Entidad): void {
	const tile = Mapa.obtenerTile(actor.posicion);
	const salud = actor.statsComp?.salud;
	if (salud) salud.actual = 0;
	Morir(actor);
	Eventos.emitir('muerte', { objetivo: actor, tile, causa: CAUSA_DEBUG, ...comoJefe(actor) });
}

/** Lo saca del mapa y de la cola sin dejar nada (DBGA-2). */
export function quitarDelMundo(actor: Entidad): void {
	const tile = Mapa.obtenerTile(actor.posicion);
	if (tile.actor === actor) tile.actor = null;
	if (actor.aiComp) {
		actor.aiComp.estaActivo = false;
		EventManager.quitar(actor);
	}
}

/**
 * Le pone ese estado de la IA (DBGA-2), sin actuar: actúa con él en su turno. En `combat`, va hacia donde está el jugador;
 * en `idle`, olvida a sus agresores y su búsqueda; en `searching`, busca alrededor de donde está.
 */
export function cambiarEstadoDeIA(actor: Entidad, estado: Estado, jugador?: Entidad): void {
	const ia = actor.aiComp;
	if (!ia || actor.flags.has('JUGADOR')) return;
	ia.estadoActual = estado;
	ia.busqueda = undefined;
	if (estado === 'idle') ia.agresores = undefined;
	if (estado === 'combat' && jugador?.posicion) ia.ultimaPosicionVista = { ...jugador.posicion };
}

/** Mata a los enemigos del jugador que él ve (DBGA-3). Devuelve cuántos. */
export function matarEnemigosVisibles(jugador: Entidad): number {
	const enemigos = [...enemigosVisibles(jugador)];
	enemigos.forEach(matar);
	return enemigos.length;
}

/** Pone la reputación del actor con la facción en ese valor absoluto (DBGA-4, RB-12), con `cambiarReputacion`: avisa si cambia la actitud. */
export function fijarReputacion(actor: Entidad, faccion: string, valor: number): void {
	const limitado = Math.max(REPUTACION_MINIMA, Math.min(REPUTACION_MAXIMA, Math.round(valor)));
	cambiarReputacion(actor, faccion, limitado - reputacionCon(actor, faccion));
}
