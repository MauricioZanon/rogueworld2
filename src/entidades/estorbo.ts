import type Entidad from './Entidad';
import type Item from './Item';
import { RANURAS } from './ranuras';
import type { Modificador, Stat } from './stats/tipos';

/**
 * El estorbo de la armadura (spec `specs/archivo/49-stamina-encumbrance-y-velocidad.md`, punto 3; `Bulk` en la interfaz): la suma del
 * `armaduraComp.estorbo` de lo que el actor tiene puesto, la base del stat `estorbo`. Estos modificadores `Stats` los suma en cada
 * lectura: no se guardan. Sin dependencias de `Stats`, que lo importa.
 */

/** La fuente de los modificadores que da el estorbo. */
export const FUENTE_ESTORBO = 'estorbo';
/** Lo que cambia cada stat por punto de estorbo (ESB-2). */
export const STATS_POR_ESTORBO: Readonly<Partial<Record<Stat, number>>> = Object.freeze({ esquiva: -1, sigilo: -2, lanzarHechizos: -2 });
/** Cuánto más cuesta todo lo que gasta stamina por cada punto de estorbo (ESB-3). */
export const GASTO_POR_ESTORBO = 0.05;

/** Lo que tiene puesto y estorba, en el orden de las ranuras. */
export function itemsQueEstorban(actor: Entidad): Item[] {
	const equipo = actor.inventarioComp?.equipo ?? {};
	return RANURAS.map((ranura) => equipo[ranura]).filter((item) => item?.armaduraComp?.estorbo);
}

/** Lo que el estorbo le cambia al stat: nada si no estorba o si ese stat no depende de él. */
export function modificadoresDelEstorbo(stat: Stat, estorbo: number): Modificador[] {
	const porPunto = STATS_POR_ESTORBO[stat];
	return porPunto && estorbo > 0 ? [{ fuente: FUENTE_ESTORBO, nombre: 'bulk', stat, tipo: 'suma', valor: porPunto * estorbo }] : [];
}
