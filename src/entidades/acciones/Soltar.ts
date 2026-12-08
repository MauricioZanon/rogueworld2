import Mapa from '../../mapa/Mapa';
import { Eventos } from '../../utils/eventos/Eventos';
import Entidad from '../Entidad';
import Item from '../Item';

/**
 * Pasa el item del inventario del actor a su tile, arriba de la pila. Devuelve `false` (no consume el turno) si no lo
 * lleva. Avisa por `Eventos` (`soltar`).
 */
export default (actor: Entidad, item: Item): boolean => {
	const items = actor.inventarioComp?.items;
	const indice = items?.indexOf(item) ?? -1;
	if (indice < 0) {
		return false;
	}
	items.splice(indice, 1);
	const tile = Mapa.obtenerTile(actor.posicion);
	tile.agregarItem(item);
	Eventos.emitir('soltar', { actor, item, tile });
	return true;
};
