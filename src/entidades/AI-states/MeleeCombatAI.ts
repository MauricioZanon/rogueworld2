import { Direcciones } from '../../mapa/Direcciones';
import Mapa from '../../mapa/Mapa';
import { PosicionLocal, distanciaEntre, obtenerGlobal, obtenerLocal } from '../../mapa/Posicion';
import Tile from '../../mapa/Tile';
import { aStar } from '../../utils/path-finding/AStar';
import Acciones from '../acciones/Acciones';
import { atravesarPara } from '../acciones/atravesar';
import Entidad from '../Entidad';
import { esPeligroso } from '../transitabilidad';
import AIState from './AIState';
import { sonEnemigos } from '../Facciones';
import { cambiarEstado, enemigoALaVista } from './percepcion';
import { TURNOS_DE_BUSQUEDA } from './BuscandoAI';
import { reaccionar } from './reflejos';

/**
 * Alcanza para rodear obstáculos dentro del rango de visión. Si el camino es más largo, el NPC no lo encuentra:
 * espera mientras vea al enemigo, o lo da por perdido.
 */
export const MAX_NODOS_PERSECUCION = 500;

/**
 * Combate cuerpo a cuerpo (`meleeCombat`): persigue al enemigo visible más cercano (`enemigoALaVista`) y lo ataca.
 * - Si ve uno, recuerda dónde está (`aiComp.ultimaPosicionVista`): si está adyacente lo ataca y, si no, da un paso
 *   hacia él por el camino más corto.
 * - Si no ve a ninguno, va hasta la última posición donde vio uno. Si llega (o no hay camino) y no ve a nadie, pasa
 *   a `searching`, que lo busca alrededor de ese lugar (`aiComp.busqueda`).
 * - Si otro actor le bloquea el paso, lo ataca si es un enemigo; si no (un aliado o un neutral), espera.
 * Antes que nada se cura si lo necesita o huye si le queda poca vida (`reaccionar`, spec `specs/archivo/14-ia-ampliada.md`).
 */
export default class MeleeCombatAI implements AIState {

	public actuar(entidad: Entidad): boolean {
		return reaccionar(entidad) ?? perseguir(entidad);
	}

}

/**
 * El turno de `meleeCombat` sin las reacciones (ADI-4): perseguir al enemigo visible más cercano y atacarlo, o ir a
 * buscarlo adonde lo vio. Los otros estados de combate lo usan cuando no pueden hacer lo suyo.
 */
export function perseguir(entidad: Entidad): boolean {
	const ia = entidad.aiComp;
	const enemigo = enemigoALaVista(entidad);
	if (enemigo) {
		ia.ultimaPosicionVista = { ...enemigo.posicion };
	}
	const destino = ia.ultimaPosicionVista;
	const paso = destino && distanciaEntre(entidad.posicion, destino) > 0
		? siguientePaso(entidad, destino)
		: null;

	if (!paso) {
		if (enemigo) {
			// Lo ve pero no encuentra el camino: no lo da por perdido.
			return Acciones.esperar(entidad);
		}
		ia.busqueda = { centro: { ...(destino ?? entidad.posicion) }, turnosRestantes: TURNOS_DE_BUSQUEDA };
		ia.ultimaPosicionVista = undefined;
		return cambiarEstado(entidad, 'searching');
	}
	if (paso.actor && !sonEnemigos(entidad, paso.actor)) {
		return Acciones.esperar(entidad);
	}
	// Si en el paso hay un enemigo (el perseguido u otro), `bump` lo ataca.
	return Acciones.bump(entidad, Direcciones.obtenerDireccionDesde(entidad.posicion, paso.posicion));
}

/**
 * El tile adyacente por el que sigue el camino más corto hacia `destino`, o `null` si no lo hay. El camino puede pasar por
 * las puertas que la entidad atraviesa (`comoAtravesar`, spec `specs/archivo/20-cerraduras-y-barreras.md`, IAB-4): `bump` las abre, les abre
 * la cerradura con la llave, las destraba o las golpea hasta romperlas. No pasa por tiles que queman, salvo el
 * destino (FUE-2 de `specs/archivo/16-luz-y-fuego.md`: ahí está el enemigo, al que ataca sin entrar).
 */
export function siguientePaso(entidad: Entidad, destino: PosicionLocal): Tile | null {
	const origen = entidad.posicion;
	if (distanciaEntre(origen, destino) === 1) {
		return Mapa.obtenerTile(destino);
	}
	const tileDestino = Mapa.obtenerTile(destino);
	const camino = aStar(obtenerGlobal(origen), obtenerGlobal(destino), {
		maxNodos: MAX_NODOS_PERSECUCION,
		atravesar: atravesarPara(entidad),
		puedePasar: (tile) => tile === tileDestino || !esPeligroso(entidad, tile),
		actor: entidad,
	});
	return camino ? Mapa.obtenerTile(obtenerLocal(camino[0])) : null;
}
