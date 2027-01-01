import { Direcciones } from '../../mapa/Direcciones';
import Mapa from '../../mapa/Mapa';
import { distanciaEntre } from '../../mapa/Posicion';
import Tile from '../../mapa/Tile';
import Acciones from '../acciones/Acciones';
import { corriendoSiPuede } from '../correr';
import { CONFIANZA_MAXIMA, confianzaDe, esManso } from '../domar';
import Entidad from '../Entidad';
import AIState from './AIState';
import { sonEnemigos } from '../Facciones';
import { jefeDe } from '../registroDeSeguidores';
import { esPeligroso } from '../transitabilidad';
import { DISTANCIA_AL_SEGUIR } from './grupo';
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
			// Quien sigue a alguien no se queda escondido: vuelve con él (SEO-6 de `specs/archivo/66-seguidores.md`).
			if (entidad.aiComp.estadoActual === 'flee' && !entidad.seguidor && (debeHuir(entidad) || seReponeEscondido(entidad))) {
				return Acciones.esperar(entidad);
			}
			entidad.aiComp.ultimaPosicionVista = undefined;
			return cambiarEstado(entidad, 'idle');
		}

		if (estaASalvoConSuJefe(entidad, amenazas)) return Acciones.esperar(entidad);
		const paso = pasoHaciaSuJefe(entidad, amenazas) ?? pasoParaAlejarse(entidad, amenazas);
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

/** A más tiles que estos de la amenaza más cercana, el que huyó hasta su jefe se queda con él. */
const DISTANCIA_A_SALVO = 5;

/** Hacia quién huye: su jefe; el ganado, solo si lo está siguiendo y no es a él a quien le teme. */
function conQuienVuelve(entidad: Entidad): Entidad | undefined {
	const jefe = jefeDe(entidad);
	return esManso(entidad) && (entidad.seguidor.orden !== 'seguir' || confianzaDe(entidad, jefe) < CONFIANZA_MAXIMA) ? undefined : jefe;
}

/** Si el seguidor que huye ya está al lado de su jefe y lejos de lo que lo amenaza (SEO-6 de `specs/archivo/66-seguidores.md`). */
function estaASalvoConSuJefe(entidad: Entidad, [amenaza]: Entidad[]): boolean {
	const jefe = conQuienVuelve(entidad);
	return !!jefe?.posicion && distanciaEntre(entidad.posicion, jefe.posicion) <= DISTANCIA_AL_SEGUIR
		&& distanciaEntre(entidad.posicion, amenaza.posicion) > DISTANCIA_A_SALVO;
}

/** El paso libre que acerca al seguidor a su jefe sin acercarlo a lo que lo amenaza, o `null` si no hay o ya está con él. */
function pasoHaciaSuJefe(entidad: Entidad, amenazas: Entidad[]): Tile | null {
	const jefe = conQuienVuelve(entidad);
	if (!jefe?.posicion) return null;
	const actual = distanciaEntre(entidad.posicion, jefe.posicion);
	if (actual <= DISTANCIA_AL_SEGUIR || actual === Infinity) return null;
	const aLaMasCercana = (tile: Tile): number => Math.min(...amenazas.map(({ posicion }) => distanciaEntre(tile.posicion, posicion)));
	const ahora = aLaMasCercana(Mapa.obtenerTile(entidad.posicion));
	return Direcciones.TODAS
		.map((direccion) => Mapa.obtenerTile(entidad.posicion, direccion))
		.filter((tile) => tile.estaLibre(entidad) && !esPeligroso(entidad, tile) && aLaMasCercana(tile) >= Math.max(2, ahora) && distanciaEntre(tile.posicion, jefe.posicion) < actual)
		.sort((a, b) => aLaMasCercana(b) - aLaMasCercana(a))[0] ?? null;
}
