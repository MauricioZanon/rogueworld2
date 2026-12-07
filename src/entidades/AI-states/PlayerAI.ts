import { Direccion, Direcciones } from '../../mapa/Direcciones';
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
	 * Da el próximo paso de `movimientoComp.path`. Si el paso está bloqueado, descarta el camino
	 * y no consume el turno: el `EventManager` vuelve a esperar el input del jugador.
	 */
	public actuar(entidad: Entidad): boolean {
		const path = entidad.movimientoComp.path;
		// Los pasos iguales a la posición actual no son movimientos (el A* incluye el tile de partida).
		let direccion: Direccion | null = null;
		while (!direccion && path.length) {
			direccion = Direcciones.obtenerDireccionDesde(entidad.posicion, path.shift().posicion);
		}
		if (!direccion) {
			// El camino terminaba en el propio tile: el jugador espera un turno.
			return Acciones.esperar(entidad);
		}
		const consumioTurno = Acciones.bump(entidad, direccion);
		if (!consumioTurno) {
			entidad.movimientoComp.path = [];
		}
		return consumioTurno;
	}
	
}
