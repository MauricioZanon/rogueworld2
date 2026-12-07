import Tile from '../../mapa/Tile';
import Entidad from '../Entidad';

/** Mueve al actor al tile de destino. Devuelve `false` (no consume el turno) si el destino es intransitable u ocupado. */
export default (actor: Entidad, tileOrigen: Tile, tileDestino: Tile): boolean => {
	if (!tileDestino.estaLibre()) {
		return false;
	}
	// Solo se vacía el origen si el actor está ahí: si no, se borraría del mapa a otro actor.
	if (tileOrigen.actor === actor) {
		tileOrigen.actor = null;
	}
	tileDestino.actor = actor;
	return true;
};
