import Mapa from '../../mapa/Mapa';
import { PosicionLocal } from '../../mapa/Posicion';
import Tile from '../../mapa/Tile';
import { useStore } from '../../store/store';
import { calcularFOV } from '../../utils/FOV/FOV';
import Entidad from '../Entidad';

export default (actor: Entidad): boolean => {
	const origen: Tile = Mapa.obtenerTile(actor.posicion);
	const destino: Tile = obtenerTileInferior(origen);
	if (origen.feature?.flags.has('BAJADA')) {
		origen.actor = null;
		destino.actor = actor;
		useStore.getState().setCentroPantalla(destino.posicion);
		calcularFOV(actor);
		return true;
	}
	return false;
};

function obtenerTileInferior (origen: Tile): Tile {
	const posicionDestino: PosicionLocal = { ...origen.posicion };
	posicionDestino.cz++;
	return Mapa.obtenerTile(posicionDestino);
}
