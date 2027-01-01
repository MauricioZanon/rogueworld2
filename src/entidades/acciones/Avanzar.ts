import { tipoDeTiempoEn } from '../../mapa/meteorologia/meteorologia';
import Tile from '../../mapa/Tile';
import { EventManager } from '../../utils/event-manager/eventManager';
import { Rastro } from '../AI-states/rastro';
import Entidad from '../Entidad';
import { COSTO_CORRIENDO, RUIDO_AL_CORRER, correEstePaso, descansarSiNoDaMas } from '../correr';
import { Fuego } from '../fuego/Fuego';
import { sufrirPeligro } from '../peligros';
import { hacerRuidoLeve } from '../ruido';
import { COSTO_SIGILOSO, RUIDO_DE_PASOS, andaSigiloso } from '../sigilo';
import { RUIDO_DE_CASCOS, carroQueArrastra, haceRuidoDeCascos, motivoParaNoLlevar, multiplicadorDeMovimiento } from '../monturas';
import { GASTO_POR_PASO, GASTO_POR_PASO_CORRIENDO, GASTO_POR_PASO_NADANDO, GASTO_POR_PASO_REMANDO, gastarStamina } from '../stamina';
import { boteDe, costoDePisar, esPeligroso, seNada, vuela } from '../transitabilidad';
import CaerEnTrampa from './CaerEnTrampa';
import { arrastrarCarro } from './Montar';
import { llevarElBote } from './Navegar';

/**
 * Mueve al actor al tile de destino. Devuelve `false` (no consume el turno) si el destino es intransitable para él u ocupado
 * (TRA-6 de `specs/archivo/36-transitabilidad-por-actor.md`), o si es peligroso para él (quema o tiene un peligro dañino) y no es el jugador
 * (FUE-2 de `specs/archivo/16-luz-y-fuego.md` y PELT-4: el jugador entra, y lo sufre). Al entrar, sufre el peligro del terreno (PELT-3).
 * El turno cuesta más si el terreno de destino tiene `costoMovimiento` (ver `AIComp.multiplicadorDeCosto`) y si en la
 * superficie hay tormenta o ventisca (el `movimiento` del tiempo, TIEE-3 de `specs/archivo/31-clima-y-temperatura.md`), y andando sigiloso
 * (`COSTO_SIGILOSO`, SIGA-2 de `specs/archivo/39-sigilo.md`). Los pasos del jugador que no anda sigiloso hacen un ruido leve (SIGR-2).
 * Montado o con un carro (spec `specs/archivo/43-monturas-y-carros.md`): no entra adonde no puede llevarlos (`motivoParaNoLlevar`, MONM-5 y CAR-3),
 * el costo se multiplica por `multiplicadorDeMovimiento` (MONM-4, CAR-4), los pasos suenan más (`RUIDO_DE_CASCOS`) y el carro pasa al
 * tile de donde salió. Corriendo (spec `specs/archivo/49-stamina-encumbrance-y-velocidad.md`, CORR-2), el paso cuesta `COSTO_CORRIENDO`, se oye más lejos
 * (`RUIDO_AL_CORRER`) y, si lo deja sin stamina, deja de correr. Todo paso a pie gasta stamina (STM-2). Los del jugador dejan
 * rastro (IAS-1 de `specs/archivo/51-ia-tactica.md`).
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
	// Antes de moverse: si ya no puede correr (está a oscuras, cargó de más), este paso lo da caminando.
	const corriendo = correEstePaso(actor);
	// Embarcado, el bote va con él (BOT-3 de `specs/archivo/67-pesca-y-botes.md`): lo mueve antes de mirar el costo y los peligros.
	const navega = !!boteDe(actor);
	// Solo se vacía el origen si el actor está ahí: si no, se borraría del mapa a otro actor.
	if (tileOrigen.actor === actor) {
		tileOrigen.actor = null;
	}
	tileDestino.actor = actor;
	if (navega) llevarElBote(actor, tileOrigen, tileDestino);
	if (actor.aiComp) {
		const tiempo = tipoDeTiempoEn(tileDestino.posicion);
		const sigilo = andaSigiloso(actor) ? COSTO_SIGILOSO : 1;
		const lleva = multiplicadorDeMovimiento(actor, !!carro);
		const carrera = corriendo ? COSTO_CORRIENDO : 1;
		actor.aiComp.multiplicadorDeCosto = costoDePisar(actor, tileDestino.terrenoEfectivo) * (tiempo?.movimiento ?? 1) * sigilo * lleva * carrera;
	}
	if (carro) {
		arrastrarCarro(actor, carro, tileOrigen);
	}
	if (actor.flags.has('JUGADOR') && !andaSigiloso(actor)) {
		const pasos = corriendo ? RUIDO_AL_CORRER : RUIDO_DE_PASOS;
		hacerRuidoLeve(tileDestino, haceRuidoDeCascos(actor, !!carro) ? RUIDO_DE_CASCOS : pasos, actor);
	}
	if (actor.flags.has('JUGADOR')) {
		Rastro.dejarRastro(tileDestino.posicion, EventManager.obtenerTurnoActual());
	}
	cansarse(actor, tileDestino, corriendo);
	if (tileDestino.quema()) {
		Fuego.quemar(actor);
	}
	sufrirPeligro(actor);
	// Quien no vio la trampa (los NPC que la ven no llegan hasta acá) o la pisa igual, cae (TRP-3 de `specs/archivo/56-refugio-y-base.md`).
	CaerEnTrampa(actor, tileDestino);
	return true;
};

/**
 * La stamina que gasta el paso (STM-2): la de correr, la de nadar (un pez no se cansa de nadar) o la de caminar, que no corta la
 * recuperación. Montado, nada: camina la montura. En un bote, la de remar.
 */
function cansarse(actor: Entidad, tile: Tile, corriendo: boolean): void {
	if (actor.montando) return;
	if (boteDe(actor)) {
		gastarStamina(actor, GASTO_POR_PASO_REMANDO);
	} else if (corriendo) {
		gastarStamina(actor, GASTO_POR_PASO_CORRIENDO);
		descansarSiNoDaMas(actor);
	} else if (seNada(tile.terrenoEfectivo) && !actor.movimientoComp?.soloPor && !vuela(actor)) {
		gastarStamina(actor, GASTO_POR_PASO_NADANDO);
	} else {
		gastarStamina(actor, GASTO_POR_PASO, { caminando: true });
	}
}
