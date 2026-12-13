import { distanciaEntre } from '../mapa/Posicion';
import { duermeElNPC } from './AI-states/rutina';
import type Entidad from './Entidad';
import { sonEnemigos } from './Facciones';
import { agregarAlInventario, cantidadQuePuedeCargar, pesoCargado, quitarDelInventario } from './inventario';
import type Item from './Item';
import { Stats } from './stats/stats';

/**
 * El comercio (spec `specs/archivo/aldeas-npc-y-comercio.md`, punto 4): lo que vale cada item, lo que cobra y paga un mercader y por qué
 * no se puede comprar o vender algo. Se paga con monedas (el item `moneda`), que se llevan en el inventario. Sin
 * dependencias de `Acciones`: lo usan las acciones (`acciones/Comerciar.ts`), los maestros y la vista.
 */

export const ID_MONEDA = 'moneda';

export function esMoneda(item: Item): boolean {
	return item.id === ID_MONEDA;
}

/** Lo que vale una unidad del item (COMR-1): el `valor` de su definición, o 0 si no tiene o si está podrido. */
export function valorDe(item: Item): number {
	return item.podrido ? 0 : item.valor ?? 0;
}

/** Cuántas monedas lleva el actor en el inventario. */
export function monedasDe(actor: Entidad): number {
	return (actor.inventarioComp?.items ?? []).filter(esMoneda).reduce((total, item) => total + item.cantidad, 0);
}

/** Lo que vende el mercader: su inventario sin las monedas (lo puesto no se vende). */
export function mercanciasDe(mercader: Entidad): Item[] {
	return (mercader.inventarioComp?.items ?? []).filter((item) => !esMoneda(item));
}

/** Lo que paga el jugador por esa cantidad del item (COMR-1): el valor por `venta`, hacia arriba, por unidad. */
export function precioDeVenta(mercader: Entidad, item: Item, cantidad = item.cantidad): number {
	return Math.ceil(valorDe(item) * (mercader.comercio?.venta ?? 1)) * cantidad;
}

/** Lo que paga el mercader por esa cantidad del item (COMR-1): el valor por `compra`, hacia abajo y al menos 1, por unidad. */
export function precioDeCompra(mercader: Entidad, item: Item, cantidad = item.cantidad): number {
	const valor = valorDe(item);
	if (valor === 0) return 0;
	return Math.max(1, Math.floor(valor * (mercader.comercio?.compra ?? 0))) * cantidad;
}

/** Cómo se lo nombra en los motivos: `merchant`. */
export function nombreDe(actor: Entidad): string {
	return actor.nombreComp?.nombre ?? actor.id;
}

/**
 * Por qué el actor no puede tratar con el otro ahora (lo común al comercio y a los maestros): no está al lado, duerme o es
 * hostil (`won't <para>`: `trade with you`, `teach you`).
 */
export function motivoParaNoTratar(actor: Entidad, otro: Entidad, para: string): string | undefined {
	const nombre = nombreDe(otro);
	if (!actor.posicion || !otro.posicion || distanciaEntre(actor.posicion, otro.posicion) !== 1) return `You have to be next to the ${ nombre }.`;
	if (duermeElNPC(otro)) return `The ${ nombre } is asleep.`;
	if (sonEnemigos(actor, otro)) return `The ${ nombre } won't ${ para }.`;
	return undefined;
}

/** Por qué no puede comerciar con el otro (COMR-2), o `undefined`. */
export function motivoParaNoComerciar(actor: Entidad, otro: Entidad): string | undefined {
	if (!otro.comercio || !otro.inventarioComp) return 'They don\'t trade.';
	if (!actor.inventarioComp) return 'You can\'t carry things.';
	return motivoParaNoTratar(actor, otro, 'trade with you');
}

/** Por qué no puede comprarle esa cantidad del item al mercader (COMR-3), o `undefined`. */
export function motivoParaNoComprar(actor: Entidad, mercader: Entidad, item: Item, cantidad = item.cantidad): string | undefined {
	const motivo = motivoParaNoComerciar(actor, mercader);
	if (motivo) return motivo;
	const nombre = nombreDe(mercader);
	if (!mercanciasDe(mercader).includes(item) || !item.esCantidadValida(cantidad)) return `The ${ nombre } doesn't have that.`;
	if (valorDe(item) === 0) return `The ${ nombre } isn't selling that.`;
	const precio = precioDeVenta(mercader, item, cantidad);
	const monedas = monedasDe(actor);
	if (precio > monedas) return `You need ${ precio } coins; you have ${ monedas }.`;
	if (cantidadQuePuedeCargar(actor, item) < cantidad) {
		return `You can't carry that much: ${ Math.round(pesoCargado(actor) * 10) / 10 }/${ Stats.valor(actor, 'pesoMaximo') } kg.`;
	}
	return undefined;
}

/** Por qué no puede venderle esa cantidad del item al mercader (COMR-3), o `undefined`. */
export function motivoParaNoVender(actor: Entidad, mercader: Entidad, item: Item, cantidad = item.cantidad): string | undefined {
	const motivo = motivoParaNoComerciar(actor, mercader);
	if (motivo) return motivo;
	const nombre = nombreDe(mercader);
	if (!actor.inventarioComp.items.includes(item) || !item.esCantidadValida(cantidad)) return 'You aren\'t carrying that.';
	if (esMoneda(item)) return 'Coins are what you pay with.';
	if (valorDe(item) === 0) return `The ${ nombre } isn't interested in that.`;
	if (precioDeCompra(mercader, item, cantidad) > monedasDe(mercader)) return `The ${ nombre } can't pay that much.`;
	return undefined;
}

/** Pasa `cantidad` monedas del inventario de `de` al de `a` (las pilas se juntan). Quien paga tiene que tenerlas. */
export function pagar(de: Entidad, a: Entidad, cantidad: number): void {
	let falta = cantidad;
	for (const pila of (de.inventarioComp?.items ?? []).filter(esMoneda)) {
		if (falta === 0) break;
		const parte = quitarDelInventario(de, pila, Math.min(falta, pila.cantidad));
		falta -= parte.cantidad;
		agregarAlInventario(a, parte);
	}
	if (falta > 0) throw new Error(`No alcanzan las monedas: faltan ${ falta }`);
}
