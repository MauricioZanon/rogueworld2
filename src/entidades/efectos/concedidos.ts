import { estaRoto } from '../durabilidad';
import type Entidad from '../Entidad';
import type Item from '../Item';
import { RANURAS } from '../ranuras';

/**
 * Los efectos que concede lo que el actor lleva puesto (MAGI-2 de `specs/archivo/38-contenido-magico.md`): el anillo de las profundidades, la
 * espada llameante. Se deducen del equipo: no vencen, no se guardan y no se quitan. Sin dependencias, para que `Efectos` y la luz
 * de los efectos lo importen sin ciclos.
 */

/** Los efectos que concede un item mientras está puesto. */
export function concedeElItem(item: Pick<Entidad, 'armaComp' | 'armaduraComp'>): readonly string[] {
	return item.armaComp?.concede ?? item.armaduraComp?.concede ?? [];
}

/** Lo que tiene puesto sin romper (uno roto no concede nada: DUG-3 de `specs/archivo/54-desgaste-y-reparacion.md`), en el orden de las ranuras. */
function puestos(actor: Entidad): Item[] {
	const equipo = actor.inventarioComp?.equipo;
	return equipo ? RANURAS.map((ranura) => equipo[ranura]).filter((item): item is Item => !!item && !estaRoto(item)) : [];
}

/** Los ids de los efectos que conceden los items que tiene puestos, en el orden de las ranuras, sin repetir. */
export function efectosConcedidos(actor: Entidad): string[] {
	return [...new Set(puestos(actor).flatMap((item) => concedeElItem(item)))];
}

/** El primer item puesto que concede el efecto, o `undefined`. */
export function itemQueConcede(actor: Entidad, id: string): Item | undefined {
	return puestos(actor).find((item) => concedeElItem(item).includes(id));
}
