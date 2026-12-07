import { ESTE, NORESTE, NOROESTE, NORTE, OESTE, SUDESTE, SUDOESTE, SUR } from '../../mapa/Direcciones';
import RNG from '../../utils/RNG/RNG';
import Acciones from '../acciones/Acciones';
import Entidad from '../Entidad';
import AIState from './AIState';
import { cambiarEstado, jugadorALaVista } from './percepcion';

/**
 * Camina al azar (`randomWalk`). Si ve al jugador, pasa a su estado de combate y actúa con él en el mismo turno.
 */
export default class RandomWalkAI implements AIState {

	public exitState(): void {
		throw new Error('Method not implemented.');
	}
	enterState(): void {
		throw new Error('Method not implemented.');
	}

	private readonly direcciones = [
		NOROESTE,
		NORTE,
		NORESTE,
		OESTE,
		ESTE,
		SUDOESTE,
		SUR,
		SUDESTE,
	]

	public actuar(entidad: Entidad): boolean {
		// En combate no vuelve a cambiar: pasa si el estado de combate de la entidad es también `randomWalk`.
		if (entidad.aiComp.estadoActual !== 'combat' && jugadorALaVista(entidad)) {
			return cambiarEstado(entidad, 'combat');
		}
		return Acciones.bump(entidad, RNG.getElementoRandom(this.direcciones));
	}

}
