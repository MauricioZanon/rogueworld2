import { Eventos } from '../../utils/eventos/Eventos';
import { motivoParaNoPonerse } from '../cuerpo';
import Entidad from '../Entidad';
import { costoDeEquipar, ponerEquipo, ranuraDe } from '../equipo';
import Item from '../Item';

/**
 * Le pone al actor un item de su inventario (spec `specs/archivo/10-equipo.md`, EQA-1): lo que ocupaba sus ranuras vuelve al
 * inventario en la misma acción. Devuelve `false` (no consume el turno) si no lleva el item, si no se equipa, si es un
 * arma a dos manos y tiene un brazo inutilizado (PCC-2 de `specs/archivo/50-partes-del-cuerpo.md`) o si quitaría una mochila sin la que cargaría de más (`motivoParaNoPonerse`, MOC-2 de `specs/archivo/24-contenedores.md`). El
 * turno cuesta el de la ranura del item más el de las de lo que se quitó (`COSTO_DE_RANURA`). Avisa por `Eventos`
 * (`equipar`).
 */
export default (actor: Entidad, item: Item): boolean => {
	const items = actor.inventarioComp?.items;
	const ranura = ranuraDe(item);
	const indice = items?.indexOf(item) ?? -1;
	if (indice < 0 || !ranura || motivoParaNoPonerse(actor, item)) {
		return false;
	}
	items.splice(indice, 1);
	const quitados = ponerEquipo(actor, item);
	if (actor.aiComp) {
		actor.aiComp.multiplicadorDeCosto = costoDeEquipar(item, quitados);
	}
	Eventos.emitir('equipar', { actor, item, ranura, quitados });
	return true;
};
