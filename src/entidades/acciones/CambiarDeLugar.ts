import Mapa from '../../mapa/Mapa';
import Tile from '../../mapa/Tile';
import { EventManager } from '../../utils/event-manager/eventManager';
import { actualizarVision } from '../../utils/FOV/FOV';
import { peleaConAlguien } from '../AI-states/grupo';
import type Entidad from '../Entidad';
import { motivoParaNoLlevar, lugarLibreAlLado } from '../monturas';
import { jefeDe, sonDelMismoGrupo } from '../registroDeSeguidores';
import { boteDe, esPeligroso, puedePisar } from '../transitabilidad';
import Avanzar from './Avanzar';

/** Con quién cambió cada seguidor por última vez y en qué turno del jugador: un par no se cambia dos veces en el mismo. No se guarda. */
const ultimoCambio = new WeakMap<Entidad, { con: Entidad, turno: number }>();

/**
 * Si el actor puede cambiar de lugar con el compañero de ese tile (SEM-1 de `specs/archivo/66-seguidores.md`): su jefe, siempre que cada uno pueda pisar
 * el tile del otro; otro seguidor, además, si el compañero no pelea con alguien al lado y no cambiaron ya en este turno del jefe. Nadie le
 * cambia el lugar a su jefe.
 */
export function puedeCambiarDeLugar(actor: Entidad, destino: Tile): boolean {
	const otro = destino.actor;
	if (!otro || !actor.posicion || !sonDelMismoGrupo(actor, otro) || jefeDe(actor) === otro) return false;
	// Desde un bote, no: el otro quedaría en el agua.
	if (boteDe(actor)) return false;
	const origen = Mapa.obtenerTile(actor.posicion);
	if (!puedePisar(actor, destino.terrenoEfectivo) || !puedePisar(otro, origen.terrenoEfectivo) || motivoParaNoLlevar(actor, destino)) return false;
	if (jefeDe(otro) === actor) return true;
	const ultimo = ultimoCambio.get(actor);
	const yaCambiaron = ultimo?.con === otro && ultimo.turno === EventManager.turnoDelJugador();
	return !yaCambiaron && !esPeligroso(actor, destino) && !esPeligroso(otro, origen) && !peleaConAlguien(otro);
}

/** Cambian de lugar, con el costo del paso para el que avanza: el otro no pierde su turno. Devuelve si consumió el turno. */
export default (actor: Entidad, destino: Tile): boolean => {
	if (!puedeCambiarDeLugar(actor, destino)) return false;
	const origen = Mapa.obtenerTile(actor.posicion);
	const otro = destino.actor;
	destino.actor = null;
	if (!Avanzar(actor, origen, destino)) {
		destino.actor = otro;
		return false;
	}
	// El carro que arrastra el jefe queda en el tile que dejó: el compañero, donde haya lugar.
	const lugar = origen.estaLibre(otro) ? origen : (actor.aiComp.estaActivo && lugarLibreAlLado(actor, otro)) || origen;
	lugar.actor = otro;
	if (jefeDe(actor)) {
		const turno = EventManager.turnoDelJugador();
		ultimoCambio.set(actor, { con: otro, turno });
		ultimoCambio.set(otro, { con: actor, turno });
	}
	actualizarVision(actor);
	actualizarVision(otro);
	return true;
};
