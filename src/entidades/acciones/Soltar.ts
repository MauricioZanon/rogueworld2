import Mapa from '../../mapa/Mapa';
import Tile from '../../mapa/Tile';
import { Eventos } from '../../utils/eventos/Eventos';
import { motivoParaNoGuardar } from '../contenedores';
import Entidad from '../Entidad';
import { quitarDelInventario } from '../inventario';
import Item from '../Item';

/**
 * Pasa esa cantidad del item (por defecto, toda la pila) del inventario del actor al tile, arriba de la pila (se junta
 * con una pila igual si la hay). El tile es el del actor o uno de al lado, y puede ser un contenedor, si entra (CTN-5 de
 * `specs/archivo/24-contenedores.md`). Devuelve `false` (no consume el turno) si no lo lleva, si la cantidad no es válida o si no
 * se puede dejar ahí (`motivoParaNoGuardar`). Avisa por `Eventos` (`soltar`, con la pila del tile en que quedó, la
 * cantidad y el tile).
 */
export default (actor: Entidad, item: Item, cantidad = item.cantidad, tile: Tile = Mapa.obtenerTile(actor.posicion)): boolean => {
	if (!actor.inventarioComp?.items.includes(item) || !item.esCantidadValida(cantidad)) return false;
	if (motivoParaNoGuardar(actor, tile, item, cantidad)) return false;
	const parte = quitarDelInventario(actor, item, cantidad);
	const pila = tile.agregarItem(parte);
	Eventos.emitir('soltar', { actor, item: pila, cantidad, tile });
	return true;
};
