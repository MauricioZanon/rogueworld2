import Mapa from '../../mapa/Mapa';
import Tile from '../../mapa/Tile';
import { actualizarVision } from '../../utils/FOV/FOV';
import Entidad from '../Entidad';
import Acciones from './Acciones';

/** Baja un nivel desde un feature con `BAJADA`. No consume el turno si el otro extremo está bloqueado u ocupado. */
export default (actor: Entidad): boolean => {
	const origen: Tile = Mapa.obtenerTile(actor.posicion);
	if (!origen.feature?.flags.has('BAJADA')) {
		return false;
	}
	const destino: Tile = Mapa.obtenerTile({ ...origen.posicion, cz: origen.posicion.cz + 1 });
	const bajo = Acciones.avanzar(actor, origen, destino);
	if (bajo) {
		actualizarVision(actor);
	}
	return bajo;
};
