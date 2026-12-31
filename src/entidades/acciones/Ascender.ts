import Mapa from '../../mapa/Mapa';
import Tile from '../../mapa/Tile';
import { actualizarVision } from '../../utils/FOV/FOV';
import Entidad from '../Entidad';
import { motivoParaNoUsarEscaleras } from '../monturas';
import Acciones from './Acciones';
import { llevarAlGrupo } from './llevarAlGrupo';

/** Sube un nivel desde un feature con `SUBIDA`. No consume el turno si el otro extremo está bloqueado u ocupado. */
export default (actor: Entidad): boolean => {
	const origen: Tile = Mapa.obtenerTile(actor.posicion);
	// Montado o con un carro, no (MONM-6, CAR-3 de `specs/archivo/43-monturas-y-carros.md`).
	if (!origen.feature?.flags.has('SUBIDA') || motivoParaNoUsarEscaleras(actor)) {
		return false;
	}
	const destino: Tile = Mapa.obtenerTile({ ...origen.posicion, cz: origen.posicion.cz - 1 });
	const subio = Acciones.avanzar(actor, origen, destino);
	if (subio) {
		actualizarVision(actor);
		if (actor.aiComp?.estaActivo !== false) llevarAlGrupo(actor, origen.posicion);
	}
	return subio;
};
