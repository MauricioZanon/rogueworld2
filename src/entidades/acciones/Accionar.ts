import Mapa from '../../mapa/Mapa';
import { distanciaEntre, obtenerGlobal, obtenerLocal } from '../../mapa/Posicion';
import Tile from '../../mapa/Tile';
import { IdEntidad } from '../../types/types';
import { Eventos } from '../../utils/eventos/Eventos';
import { calcularFOV } from '../../utils/FOV/FOV';
import { EventManager } from '../../utils/event-manager/eventManager';
import type Entidad from '../Entidad';
import EntidadFactory from '../EntidadFactory';

/**
 * Acciona el mecanismo de la feature del tile (spec `specs/archivo/20-cerraduras-y-barreras.md`, MEC-1), en el propio tile o al lado: cada
 * tile del nivel a `radio` o menos (Chebyshev) con un terreno de `alterna[].de` pasa a su `a`, salvo si hay un actor o
 * items en él; la feature queda en `queda`. No guarda a qué tiles está unido: lo dice la distancia. Cuesta un turno.
 * Devuelve `false` (no consume el turno) si no puede.
 */
export default (actor: Entidad, tile: Tile): boolean => {
	if (motivoParaNoAccionar(actor, tile)) return false;
	const { mecanismo } = tile.feature;
	const cambio = new Map(mecanismo.alterna.map(({ de, a }) => [de, a]));
	const cambiados: Tile[] = [];
	const centro = obtenerGlobal(tile.posicion);
	for (let dx = -mecanismo.radio; dx <= mecanismo.radio; dx++) {
		for (let dy = -mecanismo.radio; dy <= mecanismo.radio; dy++) {
			const otro = Mapa.obtenerTile(obtenerLocal({ x: centro.x + dx, y: centro.y + dy, z: centro.z }));
			const nuevo = cambio.get(otro.terreno?.id);
			if (!nuevo || otro.actor || otro.items.length) continue;
			// Las referencias se validaron al cargar los datos.
			otro.terreno = EntidadFactory.obtenerDefinicion(nuevo as IdEntidad);
			cambiados.push(otro);
		}
	}
	tile.feature = EntidadFactory.obtenerDefinicion(mecanismo.queda as IdEntidad);
	const jugador = actor.flags.has('JUGADOR') ? actor : EventManager.obtenerJugador();
	// La memoria tiene que recordar la palanca y los rastrillos que ve como quedaron.
	const visibles = jugador?.visionComp?.tilesVisibles;
	if (visibles && [tile, ...cambiados].some((otro) => visibles.has(otro))) {
		calcularFOV(jugador);
	}
	Eventos.emitir('accionar', { actor, tile, accion: mecanismo.accion, cambiados });
	return true;
};

/** Por qué no puede accionar la feature del tile (MEC-1), o `undefined`: un mecanismo en el propio tile o al lado. */
export function motivoParaNoAccionar(actor: Entidad, tile: Tile): string | undefined {
	if (!tile.feature?.mecanismo) return 'There\'s nothing to work there.';
	if (!actor.posicion || distanciaEntre(actor.posicion, tile.posicion) > 1) return 'It\'s too far away.';
	return undefined;
}
