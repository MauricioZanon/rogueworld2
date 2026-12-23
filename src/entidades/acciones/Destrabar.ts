import Mapa from '../../mapa/Mapa';
import { distanciaEntre } from '../../mapa/Posicion';
import Tile from '../../mapa/Tile';
import { IdEntidad } from '../../types/types';
import { Eventos } from '../../utils/eventos/Eventos';
import { refrescarVisionDelJugador } from '../../utils/FOV/FOV';
import type Entidad from '../Entidad';
import EntidadFactory from '../EntidadFactory';
import { delLadoDeLaTranca } from './puertas';

/**
 * Destraba la puerta trabada del tile desde el lado de la tranca (spec `specs/archivo/20-cerraduras-y-barreras.md`, TRA-2): queda en
 * `tranca.queda`, una puerta cerrada común, y la tranca, en el tile del actor. Cuesta un turno. Devuelve `false` (no consume el turno) si no puede.
 */
export default (actor: Entidad, tile: Tile): boolean => {
	if (motivoParaNoDestrabar(actor, tile)) return false;
	// Las referencias se validaron al cargar los datos.
	const { queda, devuelve } = tile.terreno.tranca;
	tile.terreno = EntidadFactory.obtenerDefinicion(queda as IdEntidad);
	// La tranca queda en el suelo, de su lado (TRB-3 de `specs/archivo/56-refugio-y-base.md`).
	if (devuelve) Mapa.obtenerTile(actor.posicion).agregarItem(EntidadFactory.crearItem(devuelve as IdEntidad));
	refrescarVisionDelJugador(tile, actor.flags.has('JUGADOR') ? actor : undefined);
	Eventos.emitir('destrabar', { actor, tile });
	return true;
};

/** Por qué no puede destrabarla (TRA-2), o `undefined`: al lado, con `ABRE_PUERTAS` y del lado de la tranca. */
export function motivoParaNoDestrabar(actor: Entidad, tile: Tile): string | undefined {
	if (!tile.terreno?.tranca) return 'That door isn\'t barred.';
	if (!actor.posicion || distanciaEntre(actor.posicion, tile.posicion) !== 1) return 'It\'s too far away.';
	if (!actor.flags.has('ABRE_PUERTAS')) return 'You can\'t open doors.';
	if (!delLadoDeLaTranca(actor.posicion, tile)) return 'It\'s barred from the other side.';
	return undefined;
}
