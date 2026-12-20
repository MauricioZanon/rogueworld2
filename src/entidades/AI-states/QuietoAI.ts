import Acciones from '../acciones/Acciones';
import Entidad from '../Entidad';
import AIState from './AIState';
import { emboscar } from './emboscar';
import { refugiarse } from './horario';
import { investigar } from './investigar';
import { enemigoALaVista, entrarEnCombate } from './percepcion';

/**
 * Espera en su lugar (`quieto`), como un esqueleto en su nicho. Si ve a un enemigo, pasa a su estado de combate y
 * actúa con él en el mismo turno. Si sospecha del jugador, va a investigar (`investigar`, SIGR-3 de `specs/archivo/39-sigilo.md`).
 * Un emboscador oculto espera a su presa (`emboscar`) y, fuera de su horario, se refugia (`refugiarse`):
 * `specs/archivo/51-ia-tactica.md`, puntos 4 y 5.
 */
export default class QuietoAI implements AIState {

	public actuar(entidad: Entidad): boolean {
		const emboscada = emboscar(entidad);
		if (emboscada !== null) return emboscada;
		// En combate no vuelve a cambiar: pasa si el estado de combate de la entidad es también `quieto`.
		const enemigo = entidad.aiComp.estadoActual !== 'combat' ? enemigoALaVista(entidad) : null;
		if (enemigo) {
			return entrarEnCombate(entidad, enemigo);
		}
		return investigar(entidad) ?? refugiarse(entidad) ?? Acciones.esperar(entidad);
	}

}
