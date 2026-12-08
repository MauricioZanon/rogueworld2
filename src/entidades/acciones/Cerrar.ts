import Mapa from '../../mapa/Mapa';
import Tile from '../../mapa/Tile';
import { refrescarVisionDelJugador } from '../../utils/FOV/FOV';
import Entidad from '../Entidad';
import Definiciones from '../Definiciones';

/**
 * Cierra la puerta abierta del tile (un terreno con `cerrar`): la convierte en el terreno de `cerrar`. Solo pueden
 * los actores con `ABRE_PUERTAS`. Devuelve `false` (no consume el turno) si no hay una puerta abierta, si el actor no
 * puede o si hay un actor o items en la puerta.
 */
export default (actor: Entidad, tile: Tile): boolean => {
	const cerrada = tile.terreno?.cerrar;
	if (!cerrada || !actor.flags.has('ABRE_PUERTAS') || !estaDespejada(tile)) {
		return false;
	}
	// La referencia se validó al cargar los datos: es un terreno existente.
	tile.terreno = Definiciones.obtener(cerrada);
	refrescarVisionDelJugador(tile);
	return true;
};

/** Las puertas abiertas adyacentes al actor que se pueden cerrar ahora (sin actores ni items). */
export function puertasParaCerrar(actor: Entidad): Tile[] {
	return Mapa.obtenerTilesAdyacentes(actor.posicion).filter((tile) => tile.terreno?.cerrar && estaDespejada(tile));
}

function estaDespejada(tile: Tile): boolean {
	return !tile.actor && tile.items.length === 0;
}
