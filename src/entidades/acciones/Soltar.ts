import Mapa from '../../mapa/Mapa';
import { Eventos } from '../../utils/eventos/Eventos';
import Entidad from '../Entidad';
import { quitarDelInventario } from '../inventario';
import Item from '../Item';

/**
 * Pasa esa cantidad del item (por defecto, toda la pila) del inventario del actor a su tile, arriba de la pila (se
 * junta con una pila igual si la hay). Devuelve `false` (no consume el turno) si no lo lleva o si la cantidad no es
 * válida. Avisa por `Eventos` (`soltar`, con la pila del tile en que quedó y la cantidad).
 */
export default (actor: Entidad, item: Item, cantidad = item.cantidad): boolean => {
	const parte = quitarDelInventario(actor, item, cantidad);
	if (!parte) {
		return false;
	}
	const tile = Mapa.obtenerTile(actor.posicion);
	const pila = tile.agregarItem(parte);
	Eventos.emitir('soltar', { actor, item: pila, cantidad, tile });
	return true;
};
