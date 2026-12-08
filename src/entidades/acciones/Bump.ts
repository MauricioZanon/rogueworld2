import { Direccion } from '../../mapa/Direcciones';
import Mapa from '../../mapa/Mapa';
import Tile from '../../mapa/Tile';
import { actualizarVision } from '../../utils/FOV/FOV';
import Entidad from '../Entidad';
import { sonEnemigos } from '../Facciones';
import { puedeAbrir } from './puertas';
import Acciones from './Acciones';

/**
 * La acción de moverse hacia una dirección: ataca si hay un enemigo en el destino (un aliado o un neutral lo bloquea:
 * no consume el turno), abre la puerta cerrada si el actor puede y, si no, avanza. Devuelve si consumió el turno.
 */
export default (actor: Entidad, direccion: Direccion): boolean => {
	const tileOrigen: Tile = Mapa.obtenerTile(actor.posicion);
	const tileDestino: Tile = Mapa.obtenerTile(actor.posicion, direccion);
	if (tileDestino.actor) {
		return sonEnemigos(actor, tileDestino.actor) && Acciones.atacar(actor, tileDestino);
	}
	if (puedeAbrir(actor, tileDestino)) {
		return Acciones.abrir(actor, tileDestino);
	}
	const avanzo = Acciones.avanzar(actor, tileOrigen, tileDestino);
	if (avanzo) {
		actualizarVision(actor);
	}
	return avanzo;
};
