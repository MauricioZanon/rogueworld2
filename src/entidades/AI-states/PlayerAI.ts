import { Direcciones } from '../../mapa/Direcciones';
import { distanciaEntre as distancia } from '../../mapa/Posicion';
import { puedeAbrir } from '../acciones/puertas';
import Acciones from '../acciones/Acciones';
import Entidad from '../Entidad';
import { sonEnemigos } from '../Facciones';
import { Vigilancia } from '../componentes/MovimientoComp';
import { Eventos } from '../../utils/eventos/Eventos';
import AIState from './AIState';

export default class PlayerAI implements AIState {

	/**
	 * Da el próximo paso de `movimientoComp.path`. Descarta el camino sin atacar ni consumir el turno (el
	 * `EventManager` vuelve a esperar el input) si el paso no es adyacente, está ocupado por un actor o es
	 * intransitable, o si desde el turno anterior apareció un enemigo a la vista o el jugador recibió daño. Si el paso
	 * es una puerta cerrada que puede abrir, la abre (consume el turno) y da el paso en el turno siguiente. Si lo
	 * interrumpe un enemigo o el daño, emite `caminoInterrumpido` con el motivo.
	 */
	public actuar(entidad: Entidad): boolean {
		const path = entidad.movimientoComp.path;
		const interrupcion = this.buscarInterrupcion(entidad);
		if (interrupcion) {
			Eventos.emitir('caminoInterrumpido', { actor: entidad, ...interrupcion });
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
		if (distancia(entidad.posicion, siguiente.posicion) !== 1 || siguiente.actor) {
			return this.descartarCamino(entidad);
		}
		if (puedeAbrir(entidad, siguiente)) {
			// Abrir la puerta consume el turno; el paso queda para el turno siguiente.
			return Acciones.abrir(entidad, siguiente) || this.descartarCamino(entidad);
		}
		if (siguiente.terreno.flags.has('INTRANSITABLE')) {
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
	 * vista y vuelve a entrar, sí. En el primer turno de un camino solo se guarda. Devuelve el motivo para
	 * interrumpir el camino (el enemigo nuevo más cercano tiene prioridad sobre el daño), o `null` si no hay.
	 */
	private buscarInterrupcion(entidad: Entidad): { enemigo?: Entidad } | null {
		const movimiento = entidad.movimientoComp;
		const anterior = movimiento.vigilancia?.path === movimiento.path ? movimiento.vigilancia : undefined;
		const actual: Vigilancia = {
			path: movimiento.path,
			enemigosVisibles: enemigosVisibles(entidad),
			salud: entidad.statsComp?.salud.actual,
		};
		movimiento.vigilancia = actual;
		if (!anterior) return null;
		const nuevos = [...actual.enemigosVisibles].filter((enemigo) => !anterior.enemigosVisibles.has(enemigo));
		if (nuevos.length) {
			const masCercano = nuevos.reduce((a, b) => (distancia(entidad.posicion, b.posicion) < distancia(entidad.posicion, a.posicion) ? b : a));
			return { enemigo: masCercano };
		}
		return actual.salud < anterior.salud ? {} : null;
	}

}

/** Los enemigos (`sonEnemigos`) que ve la entidad: los neutrales y los aliados no interrumpen el camino. */
function enemigosVisibles(entidad: Entidad): Set<Entidad> {
	const enemigos = new Set<Entidad>();
	entidad.visionComp?.tilesVisibles?.forEach((tile) => {
		if (tile.actor && sonEnemigos(entidad, tile.actor)) enemigos.add(tile.actor);
	});
	return enemigos;
}