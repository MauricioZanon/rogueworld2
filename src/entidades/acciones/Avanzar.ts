import { tipoDeTiempoEn } from '../../mapa/meteorologia/meteorologia';
import Tile from '../../mapa/Tile';
import Entidad from '../Entidad';
import { Fuego } from '../fuego/Fuego';
import { sufrirPeligro } from '../peligros';
import { esPeligroso } from '../transitabilidad';

/**
 * Mueve al actor al tile de destino. Devuelve `false` (no consume el turno) si el destino es intransitable para él u ocupado
 * (TRA-6 de `specs/archivo/transitabilidad-por-actor.md`), o si es peligroso para él (quema o tiene un peligro dañino) y no es el jugador
 * (FUE-2 de `specs/archivo/luz-y-fuego.md` y PELT-4: el jugador entra, y lo sufre). Al entrar, sufre el peligro del terreno (PELT-3).
 * El turno cuesta más si el terreno de destino tiene `costoMovimiento` (ver `AIComp.multiplicadorDeCosto`) y si en la
 * superficie hay tormenta o ventisca (el `movimiento` del tiempo, TIEE-3 de `specs/archivo/clima-y-temperatura.md`).
 */
export default (actor: Entidad, tileOrigen: Tile, tileDestino: Tile): boolean => {
	if (!tileDestino.estaLibre(actor)) {
		return false;
	}
	if (esPeligroso(actor, tileDestino) && !actor.flags.has('JUGADOR')) {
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
	sufrirPeligro(actor);
	return true;
};
