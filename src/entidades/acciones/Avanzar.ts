import { tipoDeTiempoEn } from '../../mapa/meteorologia/meteorologia';
import Tile from '../../mapa/Tile';
import Entidad from '../Entidad';
import { Fuego } from '../fuego/Fuego';
import { sufrirPeligro } from '../peligros';
import { hacerRuidoLeve } from '../ruido';
import { COSTO_SIGILOSO, RUIDO_DE_PASOS, andaSigiloso } from '../sigilo';
import { esPeligroso } from '../transitabilidad';

/**
 * Mueve al actor al tile de destino. Devuelve `false` (no consume el turno) si el destino es intransitable para él u ocupado
 * (TRA-6 de `specs/archivo/transitabilidad-por-actor.md`), o si es peligroso para él (quema o tiene un peligro dañino) y no es el jugador
 * (FUE-2 de `specs/archivo/luz-y-fuego.md` y PELT-4: el jugador entra, y lo sufre). Al entrar, sufre el peligro del terreno (PELT-3).
 * El turno cuesta más si el terreno de destino tiene `costoMovimiento` (ver `AIComp.multiplicadorDeCosto`) y si en la
 * superficie hay tormenta o ventisca (el `movimiento` del tiempo, TIEE-3 de `specs/archivo/clima-y-temperatura.md`), y andando sigiloso
 * (`COSTO_SIGILOSO`, SIGA-2 de `specs/archivo/sigilo.md`). Los pasos del jugador que no anda sigiloso hacen un ruido leve (SIGR-2).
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
		const sigilo = andaSigiloso(actor) ? COSTO_SIGILOSO : 1;
		actor.aiComp.multiplicadorDeCosto = (tileDestino.terreno?.costoMovimiento ?? 1) * (tiempo?.movimiento ?? 1) * sigilo;
	}
	if (actor.flags.has('JUGADOR') && !andaSigiloso(actor)) {
		hacerRuidoLeve(tileDestino, RUIDO_DE_PASOS, actor);
	}
	if (tileDestino.quema()) {
		Fuego.quemar(actor);
	}
	sufrirPeligro(actor);
	return true;
};
