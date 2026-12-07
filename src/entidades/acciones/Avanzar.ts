import Tile from '../../mapa/Tile';
import { useStore } from '../../store/store';
import Entidad from '../Entidad';

/** Mueve al actor al tile de destino. Devuelve `false` (no consume el turno) si el destino es intransitable. */
export default (actor: Entidad, tileOrigen: Tile, tileDestino: Tile): boolean => {
	if (tileDestino.terreno.flags.has('INTRANSITABLE')) {
		return false;
	}
	tileOrigen.actor = null;
	tileDestino.actor = actor;
	useStore.getState().setCentroPantalla(tileDestino.posicion);
	return true;
};
