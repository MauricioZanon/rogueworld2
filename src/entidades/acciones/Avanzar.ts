import { tipoDeTiempoEn } from '../../mapa/meteorologia/meteorologia';
import Tile from '../../mapa/Tile';
import Entidad from '../Entidad';
import { Fuego } from '../fuego/Fuego';

/**
 * Mueve al actor al tile de destino. Devuelve `false` (no consume el turno) si el destino es intransitable u ocupado,
 * o si quema y el actor no es el jugador (FUE-2 de `specs/archivo/luz-y-fuego.md`: el jugador entra, y se quema).
 * El turno cuesta más si el terreno de destino tiene `costoMovimiento` (ver `AIComp.multiplicadorDeCosto`) y si en la
 * superficie hay tormenta o ventisca (el `movimiento` del tiempo, TIEE-3 de `specs/archivo/clima-y-temperatura.md`).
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
		const tiempo = tipoDeTiempoEn(tileDestino.posicion);
		actor.aiComp.multiplicadorDeCosto = (tileDestino.terreno?.costoMovimiento ?? 1) * (tiempo?.movimiento ?? 1);
	}
	if (tileDestino.quema()) {
		Fuego.quemar(actor);
	}
	return true;
};
