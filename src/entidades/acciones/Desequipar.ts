import { Eventos } from '../../utils/eventos/Eventos';
import Entidad from '../Entidad';
import { COSTO_DE_RANURA, Ranura, sacarEquipo } from '../equipo';

/**
 * Le quita al actor lo que tiene en esa ranura y lo pone en su inventario (spec `specs/archivo/equipo.md`, EQA-2). Nunca
 * falla por peso: lo puesto ya contaba. Devuelve `false` (no consume el turno) si la ranura está vacía. El turno
 * cuesta el de la ranura (`COSTO_DE_RANURA`). Avisa por `Eventos` (`desequipar`).
 */
export default (actor: Entidad, ranura: Ranura): boolean => {
	const item = sacarEquipo(actor, ranura);
	if (!item) {
		return false;
	}
	if (actor.aiComp) {
		actor.aiComp.multiplicadorDeCosto = COSTO_DE_RANURA[ranura];
	}
	Eventos.emitir('desequipar', { actor, item, ranura });
	return true;
};
