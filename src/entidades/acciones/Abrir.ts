import Tile from '../../mapa/Tile';
import { refrescarVisionDelJugador } from '../../utils/FOV/FOV';
import Entidad from '../Entidad';
import Definiciones from '../Definiciones';
import { puedeAbrir } from './puertas';

/**
 * Abre la puerta cerrada del tile (un terreno con `abrir`): la convierte en el terreno de `abrir`. Solo pueden los
 * actores con `ABRE_PUERTAS`. Devuelve `false` (no consume el turno) si no hay una puerta cerrada o el actor no puede.
 */
export default (actor: Entidad, tile: Tile): boolean => {
	if (!puedeAbrir(actor, tile)) {
		return false;
	}
	const abierta = tile.terreno.abrir;
	// La referencia se validó al cargar los datos: es un terreno existente.
	tile.terreno = Definiciones.obtener(abierta);
	refrescarVisionDelJugador(tile);
	return true;
};
