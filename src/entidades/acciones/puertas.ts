import Tile from '../../mapa/Tile';
import Entidad from '../Entidad';

/**
 * Si el actor puede abrir la puerta cerrada del tile (un terreno con `abrir`).
 * Está aparte de `Abrir` y sin dependencias (solo tipos) para que la IA lo use sin crear ciclos de imports con `Acciones`.
 */
export function puedeAbrir(actor: Entidad, tile: Tile): boolean {
	return !!tile.terreno?.abrir && actor.flags.has('ABRE_PUERTAS');
}
