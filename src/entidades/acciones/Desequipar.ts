import { Eventos } from '../../utils/eventos/Eventos';
import Entidad from '../Entidad';
import { COSTO_DE_RANURA, Ranura, motivoParaNoQuitar, sacarEquipo } from '../equipo';

/**
 * Le quita al actor lo que tiene en esa ranura y lo pone en su inventario (spec `specs/archivo/10-equipo.md`, EQA-2). Nunca
 * falla por el peso de lo que se quita (ya contaba), pero sí si es una mochila sin la que cargaría de más
 * (`motivoParaNoQuitar`, MOC-2 de `specs/archivo/24-contenedores.md`). Devuelve `false` (no consume el turno) si la ranura está
 * vacía o no se puede quitar. El turno
 * cuesta el de la ranura (`COSTO_DE_RANURA`). Avisa por `Eventos` (`desequipar`).
 */
export default (actor: Entidad, ranura: Ranura): boolean => {
	if (motivoParaNoQuitar(actor, ranura)) return false;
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
