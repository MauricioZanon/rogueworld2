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

	public actuar(entidad: Entidad): void {
		const path = entidad.movimientoComp.path;
		// Los pasos iguales a la posición actual no son movimientos (el A* incluye el tile de partida).
		let direccion: Direccion | null = null;
		while (!direccion && path.length) {
			direccion = Direcciones.obtenerDireccionDesde(entidad.posicion, path.shift().posicion);
		}
		if (direccion) {
			Acciones.bump(entidad, direccion);
		} else {
			// El camino terminaba en el propio tile: el jugador espera un turno.
			Acciones.terminarTurno(entidad);
		}
	}
	
}