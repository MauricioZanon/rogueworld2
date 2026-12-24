import { RELACION_MAXIMA, RELACION_MINIMA } from '../datos/esquemas/facciones';
import { Eventos } from '../utils/eventos/Eventos';
import type Entidad from './Entidad';
import { actitudDeValor, reputacionBase } from './Facciones';

export { UMBRAL_ALIADO, UMBRAL_HOSTIL, reputacionBase } from './Facciones';

/**
 * La reputación de un actor con cada facción (spec `specs/archivo/reputacion-bidireccional.md`): es el número de la relación entre él
 * y la facción, propio del actor. Sin nada guardado vale lo de los datos (`reputacionBase`); sube y baja de −100 a 100, y la
 * actitud sale de ella en los dos sentidos (`actitudDeValor`). Baja al atacar a alguien de esa facción que no era su
 * enemigo y al fallar un encargo; sube al cobrar uno (ENP-1 de `specs/archivo/59-encargos.md`) y al aprender
 * de un maestro que lo valora (`maestro.reputacion`: el hechicero, LPC-3 de `specs/archivo/62-locaciones-por-nivel.md`). Es estado del actor (`reputacion`, se guarda); `Facciones.valorEntre` la lee.
 */

/** El rango de la reputación. */
export const REPUTACION_MINIMA = RELACION_MINIMA;
export const REPUTACION_MAXIMA = RELACION_MAXIMA;
/** Cuánto baja la reputación con una facción al atacar a uno de los suyos que no era su enemigo. */
export const PERDIDA_POR_ATAQUE = 50;

/** La reputación del actor con la facción: la guardada o, si no tiene, la base. */
export function reputacionCon(actor: Entidad, faccion: string): number {
	return actor.reputacion?.[faccion] ?? reputacionBase(actor, faccion);
}

/**
 * Suma `cantidad` (negativa: baja) a la reputación del actor con la facción, con tope en [−100, 100], y emite `reputacion`
 * con la actitud de antes y la de después (RB-9, RB-10). Solo guarda lo que difiere de la base: si vuelve a ella, la facción
 * sale del registro.
 */
export function cambiarReputacion(actor: Entidad, faccion: string, cantidad: number): void {
	const antes = reputacionCon(actor, faccion);
	const despues = Math.max(REPUTACION_MINIMA, Math.min(REPUTACION_MAXIMA, antes + cantidad));
	if (despues === antes) return;
	const reputacion = { ...(actor.reputacion ?? {}) };
	if (despues === reputacionBase(actor, faccion)) {
		delete reputacion[faccion];
	} else {
		reputacion[faccion] = despues;
	}
	actor.reputacion = reputacion;
	Eventos.emitir('reputacion', { actor, faccion, antes, despues, actitudAntes: actitudDeValor(antes), actitudDespues: actitudDeValor(despues) });
}
