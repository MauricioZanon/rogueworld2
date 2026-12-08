import Entidad from './Entidad';
import type Item from './Item';

/** La suma de los pesos de los items que lleva el actor, en kg (0 si no tiene inventario). */
export function pesoCargado(actor: Entidad): number {
	return (actor.inventarioComp?.items ?? []).reduce((total, item) => total + item.peso, 0);
}

/** Si el actor tiene inventario y le queda lugar para el item, por su peso. */
export function puedeCargar(actor: Entidad, item: Item): boolean {
	const inventario = actor.inventarioComp;
	// Un margen para los errores de redondeo de sumar decimales (0.1 + 0.2...).
	return !!inventario && pesoCargado(actor) + item.peso <= inventario.pesoMaximo + 1e-9;
}
