import { Eventos } from '../../utils/eventos/Eventos';
import Entidad from '../Entidad';
import Item from '../Item';
import { apagarLuz, motivoParaNoApagar } from '../luces';

/**
 * Apaga la luz encendida que el actor tiene puesta (spec `specs/archivo/16-luz-y-fuego.md`, ANT-3): sigue puesta. Un turno. Devuelve
 * `false` (no consume el turno) si no está puesta o no está encendida. Avisa por `Eventos` (`apagar`).
 */
export default (actor: Entidad, item: Item): boolean => {
	if (motivoParaNoApagar(actor, item)) {
		return false;
	}
	apagarLuz(actor, item);
	Eventos.emitir('apagar', { actor, item });
	return true;
};
