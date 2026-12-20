import { Direcciones } from '../../mapa/Direcciones';
import { distanciaEntre } from '../../mapa/Posicion';
import Acciones from '../acciones/Acciones';
import { corriendoSiPuede } from '../correr';
import Entidad from '../Entidad';
import AIState from './AIState';
import { sonEnemigos } from '../Facciones';
import { amenazasALaVista, cambiarEstado } from './percepcion';
import { seReponeEscondido } from './manada';
import { curarse, debeHuir } from './reflejos';
import { pasoParaAlejarse } from './tactica';

/**
 * Huye de lo que ve y lo amenaza (`huir`, HUI-3 de `specs/archivo/14-ia-ampliada.md`): sus enemigos y, si es asustadizo, quien no
 * es su aliado y está cerca (`amenazasALaVista`, FAI-3 de `specs/archivo/18-fauna-y-caza.md`). Es el estado `flee` de todos los
 * actores (al que pasan con poca vida, ver `reaccionar`, o un animal asustado) y el de combate de las presas. En su turno:
 * - se cura si lo necesita y tiene con qué;
 * - si ve amenazas, da un paso al tile libre que más lo aleja de la más cercana (sin azar: a igual distancia, el primero
 *   en el orden de las direcciones), corriendo mientras no esté agitado (CORR-4 de
 *   `specs/archivo/49-stamina-encumbrance-y-velocidad.md`). Si ningún paso lo aleja, está acorralado: ataca al enemigo adyacente más cercano o,
 *   si no hay (un ciervo no ataca a quien no lo atacó), espera;
 * - si no ve ninguna, en `flee` y con poca vida se queda quieto (se esconde y regenera), como el malherido que se retiró con su manada
 *   (`seReponeEscondido`, IAM-3 de `specs/archivo/51-ia-tactica.md`); si no, vuelve a `idle`.
 */
export default class HuirAI implements AIState {

	public actuar(entidad: Entidad): boolean {
		const curo = curarse(entidad);
		if (curo !== null) return curo;

		const amenazas = amenazasALaVista(entidad);
		if (!amenazas.length) {
			if (entidad.aiComp.estadoActual === 'flee' && (debeHuir(entidad) || seReponeEscondido(entidad))) {
				return Acciones.esperar(entidad);
			}
			entidad.aiComp.ultimaPosicionVista = undefined;
			return cambiarEstado(entidad, 'idle');
		}

		const paso = pasoParaAlejarse(entidad, amenazas);
		if (paso) {
			return corriendoSiPuede(entidad, () => Acciones.bump(entidad, Direcciones.obtenerDireccionDesde(entidad.posicion, paso.posicion)));
		}
		const adyacente = amenazas.find((otro) => sonEnemigos(entidad, otro) && distanciaEntre(entidad.posicion, otro.posicion) === 1);
		if (adyacente) {
			return Acciones.bump(entidad, Direcciones.obtenerDireccionDesde(entidad.posicion, adyacente.posicion));
		}
		return Acciones.esperar(entidad);
	}

}
