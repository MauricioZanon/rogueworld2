import Acciones from '../acciones/Acciones';
import Entidad from '../Entidad';
import AIState from './AIState';
import { cambiarEstado, jugadorALaVista } from './percepcion';

/**
 * Espera en su lugar (`quieto`), como un esqueleto en su nicho. Si ve al jugador, pasa a su estado de combate y
 * actúa con él en el mismo turno.
 */
export default class QuietoAI implements AIState {

	public exitState(): void {
		throw new Error('Method not implemented.');
	}
	public enterState(): void {
		throw new Error('Method not implemented.');
	}

	public actuar(entidad: Entidad): boolean {
		// En combate no vuelve a cambiar: pasa si el estado de combate de la entidad es también `quieto`.
		if (entidad.aiComp.estadoActual !== 'combat' && jugadorALaVista(entidad)) {
			return cambiarEstado(entidad, 'combat');
		}
		return Acciones.esperar(entidad);
	}

}
