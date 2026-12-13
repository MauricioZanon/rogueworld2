import { Eventos } from '../utils/eventos/Eventos';
import type Entidad from './Entidad';

/**
 * La reputación de un actor con cada facción (spec `specs/archivo/aldeas-npc-y-comercio.md`, REP-1 y REP-2): empieza en 0 y baja al atacar
 * a alguien de esa facción que no era su enemigo. Con `UMBRAL_HOSTIL` o menos, la facción entera es hostil con él. Es
 * estado del actor (`reputacion`, se guarda); sin dependencias de `Facciones`, que la usa.
 */

/** Con esta reputación o menos, la facción es hostil. */
export const UMBRAL_HOSTIL = -30;
/** Cuánto baja la reputación con una facción al atacar a uno de los suyos que no era su enemigo. */
export const PERDIDA_POR_ATAQUE = 50;

/** La reputación del actor con la facción (0 si no tiene). */
export function reputacionCon(actor: Entidad, faccion: string): number {
	return actor.reputacion?.[faccion] ?? 0;
}

/** Si la reputación de `actor` con la facción de `otro` lo vuelve hostil. */
export function hostilPorReputacion(actor: Entidad, otro: Entidad): boolean {
	return otro.faccion !== undefined && reputacionCon(actor, otro.faccion) <= UMBRAL_HOSTIL;
}

/**
 * Suma `cantidad` (negativa: baja) a la reputación del actor con la facción y emite `reputacion`; con `hostil` si cruzó
 * `UMBRAL_HOSTIL` hacia abajo. Sin ceros: si vuelve a 0, la facción sale del registro.
 */
export function cambiarReputacion(actor: Entidad, faccion: string, cantidad: number): void {
	if (cantidad === 0) return;
	const antes = reputacionCon(actor, faccion);
	const despues = antes + cantidad;
	const reputacion = { ...(actor.reputacion ?? {}) };
	if (despues === 0) {
		delete reputacion[faccion];
	} else {
		reputacion[faccion] = despues;
	}
	actor.reputacion = reputacion;
	const hostil = antes > UMBRAL_HOSTIL && despues <= UMBRAL_HOSTIL;
	Eventos.emitir('reputacion', { actor, faccion, antes, despues, ...(hostil ? { hostil: true as const } : {}) });
}
