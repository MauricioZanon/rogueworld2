import { Eventos } from '../../utils/eventos/Eventos';
import Entidad from '../Entidad';
import Item from '../Item';
import { llenar, motivoParaNoRecargar } from '../luces';

/**
 * Llena una luz que se recarga (el farol, spec `specs/archivo/16-luz-y-fuego.md`, ANT-4) con una unidad de su recarga del inventario
 * (el aceite). Un turno. Devuelve `false` (no consume el turno) si no puede (`motivoParaNoRecargar`). Avisa por
 * `Eventos` (`recargar`).
 */
export default (actor: Entidad, item: Item): boolean => {
	if (motivoParaNoRecargar(actor, item)) {
		return false;
	}
	llenar(actor, item);
	Eventos.emitir('recargar', { actor, item });
	return true;
};
