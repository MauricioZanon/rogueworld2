import { Direcciones } from '../../mapa/Direcciones';
import { PosicionLocal, obtenerGlobal } from '../../mapa/Posicion';
import Acciones from '../acciones/Acciones';
import Entidad from '../Entidad';
import AIState from './AIState';

export default class PlayerAI implements AIState {

	public exitState(): void {
		throw new Error('Method not implemented.');
	}
	enterState(): void {
		throw new Error('Method not implemented.');
	}

	/**
	 * Da el próximo paso de `movimientoComp.path`. Si el paso no es adyacente, está ocupado por un actor o es
	 * intransitable, descarta el camino sin atacar ni consumir el turno: el `EventManager` vuelve a esperar el input.
	 */
	public actuar(entidad: Entidad): boolean {
		const path = entidad.movimientoComp.path;
		// Un paso igual a la posición actual no es un movimiento.
		while (path.length && distancia(entidad.posicion, path[0].posicion) === 0) {
			path.shift();
		}
		if (!path.length) {
			// El camino terminaba en el propio tile: el jugador espera un turno.
			return Acciones.esperar(entidad);
		}

		const siguiente = path[0];
		if (distancia(entidad.posicion, siguiente.posicion) !== 1 ||
				siguiente.actor ||
				siguiente.terreno.flags.has('INTRANSITABLE')) {
			return this.descartarCamino(entidad);
		}
		path.shift();
		const direccion = Direcciones.obtenerDireccionDesde(entidad.posicion, siguiente.posicion);
		return Acciones.bump(entidad, direccion) || this.descartarCamino(entidad);
	}

	private descartarCamino(entidad: Entidad): false {
		entidad.movimientoComp.path = [];
		return false;
	}

}

/** Distancia de Chebyshev entre dos posiciones; `Infinity` si están en distinto nivel. */
function distancia(a: PosicionLocal, b: PosicionLocal): number {
	const globalA = obtenerGlobal(a);
	const globalB = obtenerGlobal(b);
	if (globalA.z !== globalB.z) return Infinity;
	return Math.max(Math.abs(globalA.x - globalB.x), Math.abs(globalA.y - globalB.y));
}
