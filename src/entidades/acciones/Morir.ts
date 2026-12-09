import Mapa from '../../mapa/Mapa';
import { EventManager } from '../../utils/event-manager/eventManager';
import Entidad from '../Entidad';
import { itemsEquipados, ranuraDe, sacarEquipo } from '../equipo';

/** Saca a la entidad del mapa y de la cola de turnos, y deja en su tile los items que llevaba, también los puestos. */
export default (entidad: Entidad): void => {
	const tile = Mapa.obtenerTile(entidad.posicion);
	if (tile.actor === entidad) {
		tile.actor = null;
	}
	itemsEquipados(entidad).forEach((item) => sacarEquipo(entidad, ranuraDe(item)));
	entidad.inventarioComp?.items.splice(0).forEach((item) => tile.agregarItem(item));
	if(entidad.aiComp) {
		entidad.aiComp.estaActivo = false;
	}
	EventManager.quitar(entidad);
	if (entidad.flags.has('JUGADOR')) {
		EventManager.terminarPartida();
	}
};
