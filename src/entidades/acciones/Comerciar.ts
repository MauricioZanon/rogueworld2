import { Eventos } from '../../utils/eventos/Eventos';
import { numeroDeDia } from '../../utils/tiempo/calendario';
import { practicarElTrato } from '../seguidores';
import { Tiempo } from '../../utils/tiempo/Tiempo';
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
	const precio = precioDeVenta(mercader, item, cantidad, actor);
	pagar(actor, mercader, precio);
	const comprado = quitarDelInventario(mercader, item, cantidad);
	// Ya no es algo que el mercader compró (RNM-1 de `specs/archivo/53-renovacion-del-mundo.md`): se junta con lo del jugador.
	comprado.compradoEn = undefined;
	const pila = agregarAlInventario(actor, comprado);
	practicarElTrato(actor, mercader, numeroDeDia());
	Eventos.emitir('comercio', { actor, mercader, item: pila, cantidad, precio, tipo: 'compra' });
	return true;
}

export function vender(actor: Entidad, mercader: Entidad, item: Item, cantidad = item.cantidad): boolean {
	if (motivoParaNoVender(actor, mercader, item, cantidad)) return false;
	const precio = precioDeCompra(mercader, item, cantidad, actor);
	pagar(mercader, actor, precio);
	const vendido = quitarDelInventario(actor, item, cantidad);
	// Lo descarta al reponer, pasados `DIAS_PARA_DESCARTAR` (RNM-1 de `specs/archivo/53-renovacion-del-mundo.md`).
	vendido.compradoEn = Tiempo.obtenerTranscurrido();
	const pila = agregarAlInventario(mercader, vendido);
	practicarElTrato(actor, mercader, numeroDeDia());
	Eventos.emitir('comercio', { actor, mercader, item: pila, cantidad, precio, tipo: 'venta' });
	return true;
}
