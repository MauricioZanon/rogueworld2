import { Tipo } from './Tipos';
import type Actor from './Actor';
import type Entidad from './Entidad';
import { Stats } from './stats/stats';

/**
 * Los jefes (spec `specs/archivo/61-criaturas.md`, punto 2): actores con `jefe` en los datos. Tienen un nombre propio (lo da `EntidadFactory`), más
 * vida, un botín asegurado (`darBotin`, en `mapa/locaciones/habitantes.ts`) y no huyen (`debeHuir`).
 */

/** Por cuánto se multiplica la vida máxima de un jefe (CRJ-1). */
export const MULTIPLICADOR_DE_VIDA_DE_JEFE = 2;
/** La fuente del modificador de su vida. */
export const FUENTE_JEFE = 'jefe';

/** Si es un jefe. */
export function esJefe(actor: Entidad): boolean {
	return actor.tipo === Tipo.ACTOR && !!actor.jefe;
}

/** Le da a un jefe recién creado la vida que le toca; a los demás, nada. */
export function prepararJefe(actor: Actor): void {
	if (!esJefe(actor) || !actor.statsComp?.salud) return;
	Stats.agregarModificador(actor, { fuente: FUENTE_JEFE, nombre: 'boss', stat: 'saludMaxima', tipo: 'multiplicador', valor: MULTIPLICADOR_DE_VIDA_DE_JEFE });
	actor.statsComp.salud.actual = Stats.valor(actor, 'saludMaxima');
}
