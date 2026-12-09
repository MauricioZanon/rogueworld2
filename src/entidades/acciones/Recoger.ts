import Mapa from '../../mapa/Mapa';
import { Eventos } from '../../utils/eventos/Eventos';
import Entidad from '../Entidad';
import { agregarAlInventario, puedeCargar } from '../inventario';
import Item from '../Item';

/**
 * Pasa esa cantidad del item (por defecto, toda la pila) del tile del actor a su inventario, donde se junta con una
 * pila igual si la hay. Devuelve `false` (no consume el turno) si el item no está en ese tile, si la cantidad no es
 * válida, si el actor no tiene inventario o si no le queda lugar para ese peso. Avisa por `Eventos` (`recoger`, con la
 * pila del inventario en que quedó y la cantidad).
 */
export default (actor: Entidad, item: Item, cantidad = item.cantidad): boolean => {
	const tile = Mapa.obtenerTile(actor.posicion);
	if (!tile.items.includes(item) || !item.esCantidadValida(cantidad) || !puedeCargar(actor, item, cantidad)) {
		return false;
	}
	const pila = agregarAlInventario(actor, tile.quitarItem(item, cantidad));
	Eventos.emitir('recoger', { actor, item: pila, cantidad, tile });
	return true;
};
