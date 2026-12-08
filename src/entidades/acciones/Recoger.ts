import Mapa from '../../mapa/Mapa';
import { Eventos } from '../../utils/eventos/Eventos';
import Entidad from '../Entidad';
import { puedeCargar } from '../inventario';
import Item from '../Item';

/**
 * Pasa el item del tile del actor a su inventario. Devuelve `false` (no consume el turno) si el item no está en ese
 * tile, si el actor no tiene inventario o si no le queda lugar para su peso. Avisa por `Eventos` (`recoger`).
 */
export default (actor: Entidad, item: Item): boolean => {
	const tile = Mapa.obtenerTile(actor.posicion);
	if (!tile.items.includes(item) || !puedeCargar(actor, item)) {
		return false;
	}
	tile.quitarItem(item);
	actor.inventarioComp.items.push(item);
	Eventos.emitir('recoger', { actor, item, tile });
	return true;
};
