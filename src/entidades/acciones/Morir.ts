import type { TipoDeDaño } from '../../datos/esquemas/componentes';
import { marcarCaido } from '../../mapa/caidos';
import Mapa from '../../mapa/Mapa';
import { obtenerGlobal } from '../../mapa/Posicion';
import { EventManager } from '../../utils/event-manager/eventManager';
import RNG from '../../utils/RNG/RNG';
import { IdEntidad } from '../../types/types';
import Entidad from '../Entidad';
import { anotarMuerte } from '../encargos/progreso';
import EntidadFactory from '../EntidadFactory';
import { descubrirRasgo } from '../enciclopedia/descubrirRasgo';
import { cadaverDe } from '../ganado';
import type Item from '../Item';
import { itemsEquipados, ranuraDe, sacarEquipo } from '../equipo';
import { vaALevantarse } from '../rasgos';
import { desvincular } from '../seguidores';

/** El campo `jefe` del evento `muerte` (CRJ-3 de `specs/archivo/61-criaturas.md`), solo si murió uno. */
export function comoJefe(muerto: Entidad): { jefe?: true } {
	return muerto.jefe ? { jefe: true } : {};
}

/**
 * La chance de que una pieza que llevaba puesta quede rota al morir (BBT-2 de `specs/archivo/65-balance-de-supervivencia.md`): el equipo del
 * enemigo es botín para reparar, desarmar o vender por poco, no para ponérselo.
 */
export const CHANCE_DE_ROMPERSE_AL_MORIR = 0.92;
/** El canal de `RNG.getAleatorioDePosicion` de esa tirada. */
const CANAL_DEL_EQUIPO_ROTO = 17;

/** Rompe lo que llevaba puesto, salvo lo encantado. Lo del jugador queda como está. No consume el `RNG`. */
function romperEquipo(entidad: Entidad, puesto: readonly Item[]): void {
	if (entidad.flags.has('JUGADOR')) return;
	const { x, y, z } = obtenerGlobal(entidad.posicion);
	puesto.forEach((item, i) => {
		if (item.durabilidadMaxima === undefined || item.flags.has('ENCANTADO')) return;
		if (RNG.getAleatorioDePosicion((x * 16) + i, y, z, CANAL_DEL_EQUIPO_ROTO) < CHANCE_DE_ROMPERSE_AL_MORIR) item.durabilidad = 0;
	});
}

/**
 * Saca a la entidad del mapa y de la cola de turnos, y deja en su tile su cadáver, si tiene uno (CAD-1 de
 * `specs/archivo/18-fauna-y-caza.md`), y encima los items que llevaba, también los puestos (casi todos rotos: `romperEquipo`): el botín se ve antes que el cuerpo. Con el
 * `tipoDeDaño` del golpe que la mató, el cadáver de quien se regenera queda marcado para levantarse (CRR-4 de `specs/archivo/61-criaturas.md`).
 */
export default (entidad: Entidad, tipoDeDaño?: TipoDeDaño): void => {
	const tile = Mapa.obtenerTile(entidad.posicion);
	if (tile.actor === entidad) {
		tile.actor = null;
	}
	// El id se validó al cargar: es un item que no se apila.
	const idDelCadaver = cadaverDe(entidad);
	if (idDelCadaver) {
		const cadaver = EntidadFactory.crearItem(idDelCadaver as IdEntidad);
		if (vaALevantarse(entidad, tipoDeDaño)) marcarCaido(cadaver, entidad);
		tile.agregarItem(cadaver);
	}
	if (entidad.jefe) descubrirRasgo(entidad, 'vencido', tile);
	const puesto = itemsEquipados(entidad);
	romperEquipo(entidad, puesto);
	puesto.forEach((item) => sacarEquipo(entidad, ranuraDe(item)));
	entidad.inventarioComp?.items.splice(0).forEach((item) => tile.agregarItem(item));
	if(entidad.aiComp) {
		entidad.aiComp.estaActivo = false;
	}
	EventManager.quitar(entidad);
	// Un seguidor muere para siempre (SEG-7 de `specs/archivo/66-seguidores.md`).
	desvincular(entidad, 'muerte');
	// Si era de los que pide un encargo del jugador (ENX-1 de `specs/archivo/59-encargos.md`).
	anotarMuerte(entidad);
	if (entidad.flags.has('JUGADOR')) {
		EventManager.terminarPartida();
	}
};
