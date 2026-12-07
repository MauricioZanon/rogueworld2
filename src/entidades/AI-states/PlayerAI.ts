import { Direcciones } from '../../mapa/Direcciones';
import { PosicionLocal, obtenerGlobal } from '../../mapa/Posicion';
import Acciones from '../acciones/Acciones';
import Entidad from '../Entidad';
import { Vigilancia } from '../componentes/MovimientoComp';
import AIState from './AIState';

export default class PlayerAI implements AIState {

	public exitState(): void {
		throw new Error('Method not implemented.');
	}
	enterState(): void {
		throw new Error('Method not implemented.');
	}

	/**
	 * Da el próximo paso de `movimientoComp.path`. Descarta el camino sin atacar ni consumir el turno (el
	 * `EventManager` vuelve a esperar el input) si el paso no es adyacente, está ocupado por un actor o es
	 * intransitable, o si desde el turno anterior apareció un enemigo a la vista o el jugador recibió daño.
	 */
	public actuar(entidad: Entidad): boolean {
		const path = entidad.movimientoComp.path;
		if (this.hayQueInterrumpir(entidad)) {
			return this.descartarCamino(entidad);
		}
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
		entidad.movimientoComp.vigilancia = undefined;
		return false;
	}

	/**
	 * Compara lo que ve el jugador ahora con lo que veía al empezar su turno anterior en este mismo camino, y lo
	 * guarda para el próximo. Un enemigo que ya estaba a la vista al hacer clic no interrumpe; uno que sale de la
	 * vista y vuelve a entrar, sí. En el primer turno de un camino solo se guarda.
	 */
	private hayQueInterrumpir(entidad: Entidad): boolean {
		const movimiento = entidad.movimientoComp;
		const anterior = movimiento.vigilancia?.path === movimiento.path ? movimiento.vigilancia : undefined;
		const actual: Vigilancia = {
			path: movimiento.path,
			enemigosVisibles: enemigosVisibles(entidad),
			salud: entidad.statsComp?.salud.actual,
		};
		movimiento.vigilancia = actual;
		if (!anterior) return false;
		const aparecioUnEnemigo = [...actual.enemigosVisibles].some((enemigo) => !anterior.enemigosVisibles.has(enemigo));
		return aparecioUnEnemigo || actual.salud < anterior.salud;
	}

}

/** Los actores que ve la entidad. Mientras no haya facciones, cualquier otro actor es un enemigo. */
function enemigosVisibles(entidad: Entidad): Set<Entidad> {
	const enemigos = new Set<Entidad>();
	entidad.visionComp?.tilesVisibles?.forEach((tile) => {
		if (tile.actor && tile.actor !== entidad) enemigos.add(tile.actor);
	});
	return enemigos;
}

/** Distancia de Chebyshev entre dos posiciones; `Infinity` si están en distinto nivel. */
function distancia(a: PosicionLocal, b: PosicionLocal): number {
	const globalA = obtenerGlobal(a);
	const globalB = obtenerGlobal(b);
	if (globalA.z !== globalB.z) return Infinity;
	return Math.max(Math.abs(globalA.x - globalB.x), Math.abs(globalA.y - globalB.y));
}
