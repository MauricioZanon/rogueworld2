import { Direccion } from '../../mapa/Direcciones';
import Mapa from '../../mapa/Mapa';
import Tile from '../../mapa/Tile';
import { actualizarVision } from '../../utils/FOV/FOV';
import Entidad from '../Entidad';
import Acciones from './Acciones';

/** Ataca si hay un actor en el destino; si no, avanza. Devuelve si consumió el turno. */
export default (actor: Entidad, direccion: Direccion): boolean => {
	const tileOrigen: Tile = Mapa.obtenerTile(actor.posicion);
	const tileDestino: Tile = Mapa.obtenerTile(actor.posicion, direccion);
	if (tileDestino.actor) {
		return Acciones.atacar(actor, tileDestino);
	}
	const avanzo = Acciones.avanzar(actor, tileOrigen, tileDestino);
	if (avanzo) {
		actualizarVision(actor);
	}
	return avanzo;
};
