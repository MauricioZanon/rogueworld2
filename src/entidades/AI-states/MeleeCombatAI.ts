import { Direcciones } from '../../mapa/Direcciones';
import Mapa from '../../mapa/Mapa';
import { PosicionLocal, distanciaEntre, obtenerGlobal, obtenerLocal } from '../../mapa/Posicion';
import Tile from '../../mapa/Tile';
import { aStar } from '../../utils/path-finding/AStar';
import Acciones from '../acciones/Acciones';
import Entidad from '../Entidad';
import AIState from './AIState';
import { cambiarEstado, jugadorALaVista } from './percepcion';

/**
 * Alcanza para rodear obstáculos dentro del rango de visión. Si el camino es más largo, el NPC no lo encuentra:
 * espera mientras vea al jugador, o lo da por perdido.
 */
export const MAX_NODOS_PERSECUCION = 500;

/**
 * Combate cuerpo a cuerpo (`meleeCombat`): persigue al jugador y lo ataca.
 * - Si lo ve, recuerda dónde está (`aiComp.ultimaPosicionVista`): si está adyacente lo ataca y, si no, da un paso
 *   hacia él por el camino más corto.
 * - Si lo pierde de vista, va hasta la última posición donde lo vio. Si llega (o no hay camino) y no lo ve, pasa a
 *   `searching`.
 * - No ataca a otros actores: si uno le bloquea el paso, espera.
 */
export default class MeleeCombatAI implements AIState {

	public exitState(): void {
		throw new Error('Method not implemented.');
	}
	public enterState(): void {
		throw new Error('Method not implemented.');
	}

	public actuar(entidad: Entidad): boolean {
		const ia = entidad.aiComp;
		const jugador = jugadorALaVista(entidad);
		if (jugador) {
			ia.ultimaPosicionVista = { ...jugador.posicion };
		}
		const destino = ia.ultimaPosicionVista;
		const paso = destino && distanciaEntre(entidad.posicion, destino) > 0
			? siguientePaso(entidad.posicion, destino)
			: null;

		if (!paso) {
			if (jugador) {
				// Lo ve pero no encuentra el camino: no lo da por perdido.
				return Acciones.esperar(entidad);
			}
			ia.ultimaPosicionVista = undefined;
			return cambiarEstado(entidad, 'searching');
		}
		if (paso.actor && !paso.actor.flags.has('JUGADOR')) {
			return Acciones.esperar(entidad);
		}
		// Si el paso es el tile del jugador, `bump` lo ataca.
		return Acciones.bump(entidad, Direcciones.obtenerDireccionDesde(entidad.posicion, paso.posicion));
	}

}

/** El tile adyacente por el que sigue el camino más corto hacia `destino`, o `null` si no lo hay. */
function siguientePaso(origen: PosicionLocal, destino: PosicionLocal): Tile | null {
	if (distanciaEntre(origen, destino) === 1) {
		return Mapa.obtenerTile(destino);
	}
	const camino = aStar(obtenerGlobal(origen), obtenerGlobal(destino), MAX_NODOS_PERSECUCION);
	return camino ? Mapa.obtenerTile(obtenerLocal(camino[0])) : null;
}
