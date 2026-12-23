import Entidad from './Entidad';
import { CARGA_MAXIMA, MARGEN_DE_PESO, NivelDeEncumbrance, nivelPorCarga, pesoCargado } from './encumbrance';
import type Item from './Item';
import { lugarDelActor, ubicar } from './perecedero';
import { Stats } from './stats/stats';

export { pesoCargado };

/**
 * Cuántas veces su `pesoMaximo` levanta el actor (spec `specs/archivo/49-stamina-encumbrance-y-velocidad.md`): el jugador, hasta `CARGA_MAXIMA`
 * (CRG-2), con las penalidades del encumbrance; la IA no carga de más (CRG-3).
 */
function cargaMaximaDe(actor: Entidad): number {
	return actor.flags?.has('JUGADOR') ? CARGA_MAXIMA : 1;
}

/**
 * El encumbrance del actor (CRG-1): cuánto pasa lo que lleva de su `pesoMaximo`. Siempre `normal` sin inventario o en un mercader: su
 * mercancía no la lleva encima.
 */
export function nivelDeEncumbrance(actor: Entidad): NivelDeEncumbrance {
	if (!actor.inventarioComp || actor.comercio) return 'normal';
	return nivelPorCarga(pesoCargado(actor), Stats.valor(actor, 'pesoMaximo'));
}

/** Si el actor tiene inventario y puede levantar esa cantidad del item (por defecto, toda la pila), aunque quede con encumbrance. */
export function puedeCargar(actor: Entidad, item: Item, cantidad = item.cantidad): boolean {
	if (!actor.inventarioComp) return false;
	return pesoCargado(actor) + (item.pesoUnitario * cantidad) <= (cargaMaximaDe(actor) * Stats.valor(actor, 'pesoMaximo')) + MARGEN_DE_PESO;
}

/**
 * Cuántas unidades de la pila puede levantar el actor: de 0 a `cantidad` (todas si no pesa; 0 sin inventario). Con `carga`, sin pasar de
 * esa fracción de su `pesoMaximo` (1: sin encumbrance).
 */
export function cantidadQuePuedeCargar(actor: Entidad, item: Item, carga = cargaMaximaDe(actor)): number {
	if (!actor.inventarioComp) return 0;
	if (item.pesoUnitario === 0) return item.cantidad;
	const libre = (carga * Stats.valor(actor, 'pesoMaximo')) - pesoCargado(actor);
	return Math.max(0, Math.min(item.cantidad, Math.floor((libre / item.pesoUnitario) + MARGEN_DE_PESO)));
}

/**
 * Pone el item en el inventario del actor. Si es apilable y ya lleva una pila igual, se junta con ella, que conserva
 * su id y su lugar en la lista. Devuelve el item en que quedó. No mira el peso (ver `puedeCargar`).
 */
export function agregarAlInventario(actor: Entidad, item: Item): Item {
	const items = actor.inventarioComp.items;
	// Desde ahora se pudre donde esté el actor (PUD-1 de `specs/archivo/55-agricultura-y-conservacion.md`).
	ubicar(item, lugarDelActor(actor));
	const igual = items.find((otro) => otro.apilaCon(item));
	if (igual) {
		igual.juntar(item);
		return igual;
	}
	items.push(item);
	return item;
}

/**
 * Saca esa cantidad del item del inventario (por defecto, todo): el item entero o, con menos, una parte separada (un
 * item nuevo; el resto queda en su lugar). Devuelve lo que sacó, o `null` si no lo lleva o la cantidad no es válida.
 */
export function quitarDelInventario(actor: Entidad, item: Item, cantidad = item.cantidad): Item | null {
	const items = actor.inventarioComp?.items;
	const indice = items?.indexOf(item) ?? -1;
	if (indice < 0 || !item.esCantidadValida(cantidad)) return null;
	const parte = item.separar(cantidad);
	if (parte === item) {
		items.splice(indice, 1);
		ubicar(item, null);
	}
	return parte;
}
