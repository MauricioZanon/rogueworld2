import { Eventos } from '../../utils/eventos/Eventos';
import { motivoParaNoComprar, motivoParaNoVender, pagar, precioDeCompra, precioDeVenta } from '../comercio';
import type Entidad from '../Entidad';
import { agregarAlInventario, quitarDelInventario } from '../inventario';
import type Item from '../Item';

/**
 * Comprar y vender (spec `specs/archivo/32-aldeas-npc-y-comercio.md`, COMR-4): pasan esa cantidad del item (por defecto, toda la pila) de un
 * inventario al otro y las monedas al revés; las pilas iguales se juntan. Emiten `comercio` y consumen el turno. Si no se
 * puede (`motivoParaNoComprar`, `motivoParaNoVender`), devuelven `false` sin hacer nada.
 */

export function comprar(actor: Entidad, mercader: Entidad, item: Item, cantidad = item.cantidad): boolean {
	if (motivoParaNoComprar(actor, mercader, item, cantidad)) return false;
	const precio = precioDeVenta(mercader, item, cantidad);
	pagar(actor, mercader, precio);
	const pila = agregarAlInventario(actor, quitarDelInventario(mercader, item, cantidad));
	Eventos.emitir('comercio', { actor, mercader, item: pila, cantidad, precio, tipo: 'compra' });
	return true;
}

export function vender(actor: Entidad, mercader: Entidad, item: Item, cantidad = item.cantidad): boolean {
	if (motivoParaNoVender(actor, mercader, item, cantidad)) return false;
	const precio = precioDeCompra(mercader, item, cantidad);
	pagar(mercader, actor, precio);
	const pila = agregarAlInventario(mercader, quitarDelInventario(actor, item, cantidad));
	Eventos.emitir('comercio', { actor, mercader, item: pila, cantidad, precio, tipo: 'venta' });
	return true;
}
