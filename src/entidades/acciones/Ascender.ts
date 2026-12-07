import Mapa from '../../mapa/Mapa';
import Tile from '../../mapa/Tile';
import { actualizarVision } from '../../utils/FOV/FOV';
import Entidad from '../Entidad';
import Acciones from './Acciones';

/** Sube un nivel desde un feature con `SUBIDA`. No consume el turno si el otro extremo está bloqueado u ocupado. */
export default (actor: Entidad): boolean => {
	const origen: Tile = Mapa.obtenerTile(actor.posicion);
	if (!origen.feature?.flags.has('SUBIDA')) {
		return false;
	}
	const destino: Tile = Mapa.obtenerTile({ ...origen.posicion, cz: origen.posicion.cz - 1 });
	const subio = Acciones.avanzar(actor, origen, destino);
	if (subio) {
		actualizarVision(actor);
	}
	return subio;
};
