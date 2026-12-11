import Tile from '../../mapa/Tile';
import Entidad from '../Entidad';
import { Fuego } from '../fuego/Fuego';

/**
 * Mueve al actor al tile de destino. Devuelve `false` (no consume el turno) si el destino es intransitable u ocupado,
 * o si quema y el actor no es el jugador (FUE-2 de `specs/archivo/luz-y-fuego.md`: el jugador entra, y se quema).
 * El turno cuesta más si el terreno de destino tiene `costoMovimiento` (ver `AIComp.multiplicadorDeCosto`).
 */
export default (actor: Entidad, tileOrigen: Tile, tileDestino: Tile): boolean => {
	if (!tileDestino.estaLibre()) {
		return false;
	}
	if (tileDestino.quema() && !actor.flags.has('JUGADOR')) {
		return false;
	}
	// Solo se vacía el origen si el actor está ahí: si no, se borraría del mapa a otro actor.
	if (tileOrigen.actor === actor) {
		tileOrigen.actor = null;
	}
	tileDestino.actor = actor;
	if (actor.aiComp) {
		actor.aiComp.multiplicadorDeCosto = tileDestino.terreno?.costoMovimiento ?? 1;
	}
	if (tileDestino.quema()) {
		Fuego.quemar(actor);
	}
	return true;
};
