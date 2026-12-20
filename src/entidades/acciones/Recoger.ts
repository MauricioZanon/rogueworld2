import Mapa from '../../mapa/Mapa';
import Tile from '../../mapa/Tile';
import { Eventos } from '../../utils/eventos/Eventos';
import { itemsAccesibles, motivoParaNoAlcanzar } from '../contenedores';
import Entidad from '../Entidad';
import { agregarAlInventario, puedeCargar } from '../inventario';
import Item from '../Item';

/**
 * Pasa esa cantidad del item (por defecto, toda la pila) del tile a su inventario, donde se junta con una pila igual
 * si la hay. El tile es el del actor o uno de al lado, y puede ser un contenedor (CTN-4 de `specs/archivo/24-contenedores.md`).
 * Devuelve `false` (no consume el turno) si el item no está en ese tile, si no lo alcanza (`motivoParaNoAlcanzar`: lejos,
 * otro actor encima, un cofre cerrado con llave), si la cantidad no es válida, si el actor no tiene inventario o si no
 * puede levantar ese peso (`puedeCargar`: el jugador, hasta con encumbrance). Avisa por `Eventos` (`recoger`, con la pila del inventario en que quedó, la cantidad y
 * el tile).
 */
export default (actor: Entidad, item: Item, cantidad = item.cantidad, tile: Tile = Mapa.obtenerTile(actor.posicion)): boolean => {
	if (motivoParaNoAlcanzar(actor, tile) || !itemsAccesibles(tile).includes(item)) return false;
	if (!item.esCantidadValida(cantidad) || !puedeCargar(actor, item, cantidad)) return false;
	const pila = agregarAlInventario(actor, tile.quitarItem(item, cantidad));
	Eventos.emitir('recoger', { actor, item: pila, cantidad, tile });
	return true;
};
