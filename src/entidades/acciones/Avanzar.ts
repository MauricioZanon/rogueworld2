import { tipoDeTiempoEn } from '../../mapa/meteorologia/meteorologia';
import Tile from '../../mapa/Tile';
import Entidad from '../Entidad';
import { Fuego } from '../fuego/Fuego';
import { sufrirPeligro } from '../peligros';
import { hacerRuidoLeve } from '../ruido';
import { COSTO_SIGILOSO, RUIDO_DE_PASOS, andaSigiloso } from '../sigilo';
import { RUIDO_DE_CASCOS, carroQueArrastra, haceRuidoDeCascos, motivoParaNoLlevar, multiplicadorDeMovimiento } from '../monturas';
import { esPeligroso } from '../transitabilidad';
import { arrastrarCarro } from './Montar';

/**
 * Mueve al actor al tile de destino. Devuelve `false` (no consume el turno) si el destino es intransitable para él u ocupado
 * (TRA-6 de `specs/archivo/36-transitabilidad-por-actor.md`), o si es peligroso para él (quema o tiene un peligro dañino) y no es el jugador
 * (FUE-2 de `specs/archivo/16-luz-y-fuego.md` y PELT-4: el jugador entra, y lo sufre). Al entrar, sufre el peligro del terreno (PELT-3).
 * El turno cuesta más si el terreno de destino tiene `costoMovimiento` (ver `AIComp.multiplicadorDeCosto`) y si en la
 * superficie hay tormenta o ventisca (el `movimiento` del tiempo, TIEE-3 de `specs/archivo/31-clima-y-temperatura.md`), y andando sigiloso
 * (`COSTO_SIGILOSO`, SIGA-2 de `specs/archivo/39-sigilo.md`). Los pasos del jugador que no anda sigiloso hacen un ruido leve (SIGR-2).
 * Montado o con un carro (spec `specs/archivo/43-monturas-y-carros.md`): no entra adonde no puede llevarlos (`motivoParaNoLlevar`, MONM-5 y CAR-3),
 * el costo se multiplica por `multiplicadorDeMovimiento` (MONM-4, CAR-4), los pasos suenan más (`RUIDO_DE_CASCOS`) y el carro pasa al
 * tile de donde salió.
 */
export default (actor: Entidad, tileOrigen: Tile, tileDestino: Tile): boolean => {
	if (!tileDestino.estaLibre(actor)) {
		return false;
	}
	if (esPeligroso(actor, tileDestino) && !actor.flags.has('JUGADOR')) {
		return false;
	}
	const carro = carroQueArrastra(actor);
	if (motivoParaNoLlevar(actor, tileDestino)) {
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
		const lleva = multiplicadorDeMovimiento(actor, !!carro);
		actor.aiComp.multiplicadorDeCosto = (tileDestino.terreno?.costoMovimiento ?? 1) * (tiempo?.movimiento ?? 1) * sigilo * lleva;
	}
	if (carro) {
		arrastrarCarro(actor, carro, tileOrigen);
	}
	if (actor.flags.has('JUGADOR') && !andaSigiloso(actor)) {
		hacerRuidoLeve(tileDestino, haceRuidoDeCascos(actor, !!carro) ? RUIDO_DE_CASCOS : RUIDO_DE_PASOS, actor);
	}
	if (tileDestino.quema()) {
		Fuego.quemar(actor);
	}
	sufrirPeligro(actor);
	return true;
};
