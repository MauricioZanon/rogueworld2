import { vidaQueFalta } from '../acciones/Usar';
import { Efectos } from '../efectos/Efectos';
import Entidad from '../Entidad';
import type Item from '../Item';
import { esEfectoDeStamina } from '../stamina';
import { Stats } from '../stats/stats';

/**
 * Qué items usa la IA para curarse o curar a un aliado (HUI-5 de `specs/archivo/14-ia-ampliada.md`). Sin dependencias de `Acciones`:
 * decide, no actúa.
 */

/** Con la vida en esta fracción de la máxima o menos, un actor necesita curarse. */
export const UMBRAL_PARA_CURARSE = 0.5;

/**
 * Cuánto le sirve el item al objetivo: la vida que le cura (la inmediata más la total de los efectos periódicos que
 * aplica y que el objetivo no tiene), sin pasar de la que le falta, más 1 por cada efecto perjudicial que tiene y el
 * item le quita o le convierte (la férula). 0 si no se usa, si aplica algún efecto perjudicial o si se come despacio (`tiempo`: es una actividad,
 * y la IA no hace actividades; COM-6).
 */
export function valorCurativo(item: Item, objetivo: Entidad): number {
	const uso = item.usoComp;
	if (!uso || uso.tiempo !== undefined) return 0;
	const efectos = (uso.efectos ?? []).map((id) => Efectos.obtener(id));
	if (efectos.some((efecto) => efecto.perjudicial)) return 0;
	let curacion = uso.curacion ?? 0;
	for (const efecto of efectos) {
		const { periodico, duracion } = efecto;
		if (!periodico?.curacion || !duracion || Efectos.tiene(objetivo, efecto.id)) continue;
		curacion += periodico.curacion * Math.floor(duracion / periodico.cada);
	}
	let valor = Math.min(curacion, vidaQueFalta(objetivo));
	for (const id of [...(uso.quitaEfectos ?? []), ...(uso.convierte ? [uso.convierte.de] : [])]) {
		if (Efectos.tiene(objetivo, id) && Efectos.obtener(id).perjudicial) valor += 1;
	}
	return valor;
}

/** El item del inventario del usuario que más le sirve al objetivo (a igual valor, el primero), o `null` si ninguno sirve. */
export function itemParaCurar(usuario: Entidad, objetivo: Entidad): Item | null {
	let mejor: Item | null = null;
	let mejorValor = 0;
	for (const item of usuario.inventarioComp?.items ?? []) {
		const valor = valorCurativo(item, objetivo);
		if (valor > mejorValor) {
			mejor = item;
			mejorValor = valor;
		}
	}
	return mejor;
}

/**
 * Si el actor necesita que lo curen: la vida en `UMBRAL_PARA_CURARSE` de la máxima o menos, o un efecto perjudicial (salvo los de la
 * stamina, que se van solos).
 */
export function necesitaCura(actor: Entidad): boolean {
	const salud = actor.statsComp?.salud;
	if (salud && salud.actual <= UMBRAL_PARA_CURARSE * Stats.valor(actor, 'saludMaxima')) return true;
	return Efectos.activos(actor).some(({ id }) => Efectos.obtener(id).perjudicial && !esEfectoDeStamina(id));
}
