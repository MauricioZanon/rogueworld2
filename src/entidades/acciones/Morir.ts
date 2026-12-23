import type { TipoDeDaño } from '../../datos/esquemas/componentes';
import { marcarCaido } from '../../mapa/caidos';
import Mapa from '../../mapa/Mapa';
import { EventManager } from '../../utils/event-manager/eventManager';
import { IdEntidad } from '../../types/types';
import Entidad from '../Entidad';
import { anotarMuerte } from '../encargos/progreso';
import EntidadFactory from '../EntidadFactory';
import { descubrirRasgo } from '../enciclopedia/descubrirRasgo';
import { itemsEquipados, ranuraDe, sacarEquipo } from '../equipo';
import { vaALevantarse } from '../rasgos';

/** El campo `jefe` del evento `muerte` (CRJ-3 de `specs/archivo/61-criaturas.md`), solo si murió uno. */
export function comoJefe(muerto: Entidad): { jefe?: true } {
	return muerto.jefe ? { jefe: true } : {};
}

/**
 * Saca a la entidad del mapa y de la cola de turnos, y deja en su tile su cadáver, si tiene uno (CAD-1 de
 * `specs/archivo/18-fauna-y-caza.md`), y encima los items que llevaba, también los puestos: el botín se ve antes que el cuerpo. Con el
 * `tipoDeDaño` del golpe que la mató, el cadáver de quien se regenera queda marcado para levantarse (CRR-4 de `specs/archivo/61-criaturas.md`).
 */
export default (entidad: Entidad, tipoDeDaño?: TipoDeDaño): void => {
	const tile = Mapa.obtenerTile(entidad.posicion);
	if (tile.actor === entidad) {
		tile.actor = null;
	}
	// El id se validó al cargar: es un item que no se apila.
	if (entidad.cadaver) {
		const cadaver = EntidadFactory.crearItem(entidad.cadaver as IdEntidad);
		if (vaALevantarse(entidad, tipoDeDaño)) marcarCaido(cadaver, entidad);
		tile.agregarItem(cadaver);
	}
	if (entidad.jefe) descubrirRasgo(entidad, 'vencido', tile);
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
