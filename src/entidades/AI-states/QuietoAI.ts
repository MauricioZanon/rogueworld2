import Acciones from '../acciones/Acciones';
import Entidad from '../Entidad';
import AIState from './AIState';
import { enemigoALaVista, entrarEnCombate } from './percepcion';

/**
 * Espera en su lugar (`quieto`), como un esqueleto en su nicho. Si ve a un enemigo, pasa a su estado de combate y
 * actúa con él en el mismo turno.
 */
export default class QuietoAI implements AIState {

	public actuar(entidad: Entidad): boolean {
		// En combate no vuelve a cambiar: pasa si el estado de combate de la entidad es también `quieto`.
		const enemigo = entidad.aiComp.estadoActual !== 'combat' ? enemigoALaVista(entidad) : null;
		if (enemigo) {
			return entrarEnCombate(entidad, enemigo);
		}
		return Acciones.esperar(entidad);
	}

}
