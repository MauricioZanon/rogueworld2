import type { IdEntidad } from '../../types/types';
import type Entidad from '../Entidad';
import type Item from '../Item';

/**
 * El paquete de los encargos de llevar (spec `specs/archivo/59-encargos.md`). Todos son iguales: cualquiera sirve para entregar uno. Sin
 * dependencias, para que lo use el comercio.
 */
export const ITEM_DEL_ENCARGO = 'parcel' satisfies IdEntidad;

/** Los paquetes que lleva en el inventario. */
export function paquetesDe(actor: Entidad): Item[] {
	return (actor.inventarioComp?.items ?? []).filter(({ id }) => id === ITEM_DEL_ENCARGO);
}

/**
 * Si uno de los paquetes que lleva no es suyo para venderlo: lo tiene que entregar. Los que sobran, de encargos que fallaron, son
 * suyos y valen como cualquier cosa.
 */
export function debeEntregar(actor: Entidad, item: Item): boolean {
	if (item.id !== ITEM_DEL_ENCARGO) return false;
	const debe = (actor.encargos ?? []).filter(({ tipo }) => tipo === 'llevar').length;
	return paquetesDe(actor).length <= debe;
}
