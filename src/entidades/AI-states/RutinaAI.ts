import { ESTE, NORESTE, NOROESTE, NORTE, OESTE, SUDESTE, SUDOESTE, SUR } from '../../mapa/Direcciones';
import Mapa from '../../mapa/Mapa';
import { PosicionLocal, distanciaEntre } from '../../mapa/Posicion';
import RNG from '../../utils/RNG/RNG';
import Acciones from '../acciones/Acciones';
import Entidad from '../Entidad';
import { esPeligroso } from '../transitabilidad';
import AIState from './AIState';
import { CHANCE_DE_DAR_UN_PASO } from './DeambularAI';
import { investigar } from './investigar';
import { ir } from './ir';
import { enemigoALaVista, entrarEnCombate } from './percepcion';
import { RADIO_DE_TRABAJO, duermeElNPC, esDeDia } from './rutina';

const DIRECCIONES = [NOROESTE, NORTE, NORESTE, OESTE, ESTE, SUDOESTE, SUR, SUDESTE];

/**
 * La rutina de un aldeano (`rutina`, RUT-2 de `specs/archivo/32-aldeas-npc-y-comercio.md`), su estado tranquilo: de día va a su trabajo
 * (`aiComp.trabajo`) y anda cerca; de noche va a su hogar (`aiComp.hogar`, su cama) y duerme ahí. Despierto, si ve a un
 * enemigo entra en combate (avisa y pasa a su estado de combate: pelear o huir) y, si sospecha del jugador, va a investigar
 * (`investigar`, SIGR-3 de `specs/archivo/39-sigilo.md`). Dormido no mira (`duermeElNPC`).
 */
export default class RutinaAI implements AIState {

	public actuar(entidad: Entidad): boolean {
		if (duermeElNPC(entidad)) {
			return Acciones.esperar(entidad);
		}
		const enemigo = enemigoALaVista(entidad);
		if (enemigo) {
			return entrarEnCombate(entidad, enemigo);
		}
		const investigo = investigar(entidad);
		if (investigo !== null) return investigo;
		const ia = entidad.aiComp;
		if (!esDeDia() && ia.hogar) {
			return ir(entidad, ia.hogar);
		}
		const centro = ia.trabajo ?? ia.hogar;
		if (centro && distanciaEntre(entidad.posicion, centro) > RADIO_DE_TRABAJO) {
			return ir(entidad, centro);
		}
		return pasear(entidad, centro);
	}

}

/**
 * Uno de cada tres turnos, un paso al azar a un tile libre que no quema sin alejarse más de `RADIO_DE_TRABAJO` del centro
 * (sin centro, a cualquiera); si no, espera.
 */
function pasear(entidad: Entidad, centro: PosicionLocal | undefined): boolean {
	if (RNG.getRandom() >= CHANCE_DE_DAR_UN_PASO) {
		return Acciones.esperar(entidad);
	}
	const opciones = DIRECCIONES.filter((direccion) => {
		const tile = Mapa.obtenerTile(entidad.posicion, direccion);
		return tile.estaLibre(entidad) && !esPeligroso(entidad, tile) && (!centro || distanciaEntre(tile.posicion, centro) <= RADIO_DE_TRABAJO);
	});
	if (!opciones.length) {
		return Acciones.esperar(entidad);
	}
	return Acciones.bump(entidad, RNG.getElementoRandom(opciones)) || Acciones.esperar(entidad);
}
