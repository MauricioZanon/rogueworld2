import Mapa from '../../mapa/Mapa';
import { EventManager } from '../../utils/event-manager/eventManager';
import { IdEntidad } from '../../types/types';
import Entidad from '../Entidad';
import { anotarMuerte } from '../encargos/progreso';
import EntidadFactory from '../EntidadFactory';
import { itemsEquipados, ranuraDe, sacarEquipo } from '../equipo';

/**
 * Saca a la entidad del mapa y de la cola de turnos, y deja en su tile su cadáver, si tiene uno (CAD-1 de
 * `specs/archivo/18-fauna-y-caza.md`), y encima los items que llevaba, también los puestos: el botín se ve antes que el cuerpo.
 */
export default (entidad: Entidad): void => {
	const tile = Mapa.obtenerTile(entidad.posicion);
	if (tile.actor === entidad) {
		tile.actor = null;
	}
	// El id se validó al cargar: es un item que no se apila.
	if (entidad.cadaver) {
		tile.agregarItem(EntidadFactory.crearItem(entidad.cadaver as IdEntidad));
	}
	itemsEquipados(entidad).forEach((item) => sacarEquipo(entidad, ranuraDe(item)));
	entidad.inventarioComp?.items.splice(0).forEach((item) => tile.agregarItem(item));
	if(entidad.aiComp) {
		entidad.aiComp.estaActivo = false;
	}
	EventManager.quitar(entidad);
	// Si era de los que pide un encargo del jugador (ENX-1 de `specs/archivo/59-encargos.md`).
	anotarMuerte(entidad);
	if (entidad.flags.has('JUGADOR')) {
		EventManager.terminarPartida();
	}
};
