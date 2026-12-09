import Entidad from './Entidad';
import type Item from './Item';
import { Stats } from './stats/stats';

/** Un margen para los errores de redondeo de sumar decimales (0.1 + 0.2...). */
const MARGEN = 1e-9;

/** La suma de los pesos de los items que lleva el actor, también los que tiene puestos, en kg (0 si no tiene inventario). */
export function pesoCargado(actor: Entidad): number {
	const equipados = Object.values(actor.inventarioComp?.equipo ?? {});
	return [...(actor.inventarioComp?.items ?? []), ...equipados].reduce((total, item) => total + item.peso, 0);
}

/** Si el actor tiene inventario y le queda lugar para esa cantidad del item (por defecto, toda la pila). */
export function puedeCargar(actor: Entidad, item: Item, cantidad = item.cantidad): boolean {
	return !!actor.inventarioComp && pesoCargado(actor) + (item.pesoUnitario * cantidad) <= Stats.valor(actor, 'pesoMaximo') + MARGEN;
}

/** Cuántas unidades de la pila le entran al actor por peso: de 0 a `cantidad` (todas si no pesa; 0 sin inventario). */
export function cantidadQuePuedeCargar(actor: Entidad, item: Item): number {
	if (!actor.inventarioComp) return 0;
	if (item.pesoUnitario === 0) return item.cantidad;
	const libre = Stats.valor(actor, 'pesoMaximo') - pesoCargado(actor);
	return Math.max(0, Math.min(item.cantidad, Math.floor((libre / item.pesoUnitario) + MARGEN)));
}

/**
 * Pone el item en el inventario del actor. Si es apilable y ya lleva una pila igual, se junta con ella, que conserva
 * su id y su lugar en la lista. Devuelve el item en que quedó. No mira el peso (ver `puedeCargar`).
 */
export function agregarAlInventario(actor: Entidad, item: Item): Item {
	const items = actor.inventarioComp.items;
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
	}
	return parte;
}
