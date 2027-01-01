import { ESTE, NORESTE, NOROESTE, NORTE, OESTE, SUDESTE, SUDOESTE, SUR } from '../../mapa/Direcciones';
import RNG from '../../utils/RNG/RNG';
import Acciones from '../acciones/Acciones';
import Entidad from '../Entidad';
import AIState from './AIState';
import { emboscar } from './emboscar';
import { refugiarse } from './horario';
import { investigar } from './investigar';
import { irPorLaComida } from './irPorLaComida';
import { UMBRAL_DE_SOSPECHA, esPresa } from '../sigilo';
import { amenazasALaVista, cambiarEstado, enemigoALaVista, entrarEnCombate } from './percepcion';

/** La chance de dar un paso en cada turno: el resto, se queda (pasta, olfatea). */
export const CHANCE_DE_DAR_UN_PASO = 1 / 3;

const DIRECCIONES = [NOROESTE, NORTE, NORESTE, OESTE, ESTE, SUDOESTE, SUR, SUDESTE];

/**
 * Deambula despacio (`deambular`, FAI-2 de `specs/archivo/18-fauna-y-caza.md`): el estado tranquilo de los animales. Si ve a un
 * enemigo, entra en combate (avisa y pasa a su estado de combate); si no, si ve algo que lo asusta (`amenazasALaVista`:
 * quien no es su aliado, a su `distanciaDeHuida` o menos), huye; si no, da un paso al azar uno de cada tres turnos. Con sospecha
 * del jugador (`specs/archivo/39-sigilo.md`), una presa se queda atenta, quieta; un depredador va a investigar.
 * Uno que se puede amansar va a comer lo que le dejaron (`irPorLaComida`, `specs/archivo/68-domar-y-criar.md`).
 * Un emboscador oculto espera a su presa (`emboscar`) y, fuera de su horario, se refugia (`refugiarse`):
 * `specs/archivo/51-ia-tactica.md`, puntos 4 y 5.
 */
export default class DeambularAI implements AIState {

	public actuar(entidad: Entidad): boolean {
		const emboscada = emboscar(entidad);
		if (emboscada !== null) return emboscada;
		const enemigo = enemigoALaVista(entidad);
		if (enemigo) {
			return entrarEnCombate(entidad, enemigo);
		}
		if (amenazasALaVista(entidad).length) {
			return cambiarEstado(entidad, 'flee');
		}
		const comida = irPorLaComida(entidad);
		if (comida !== null) return comida;
		if (esPresa(entidad)) {
			if (entidad.aiComp.sospecha >= UMBRAL_DE_SOSPECHA) return Acciones.esperar(entidad);
		} else {
			const investigo = investigar(entidad);
			if (investigo !== null) return investigo;
		}
		const escondite = refugiarse(entidad);
		if (escondite !== null) return escondite;
		if (RNG.getRandom() < CHANCE_DE_DAR_UN_PASO) {
			return Acciones.bump(entidad, RNG.getElementoRandom(DIRECCIONES)) || Acciones.esperar(entidad);
		}
		return Acciones.esperar(entidad);
	}

}
