import { distanciaEntre } from '../../mapa/Posicion';
import Tile from '../../mapa/Tile';
import { Eventos } from '../../utils/eventos/Eventos';
import { refrescarVisionDelJugador } from '../../utils/FOV/FOV';
import Definiciones from '../Definiciones';
import type Entidad from '../Entidad';

/** Por qué el actor no puede rearmar el lazo del tile (TRP-1 de `specs/archivo/56-refugio-y-base.md`), o `undefined`: disparado, y en su tile o al lado. */
export function motivoParaNoRearmar(actor: Entidad, tile: Tile): string | undefined {
	if (!tile.feature?.rearma) return 'There\'s no sprung snare there.';
	if (!actor.posicion || distanciaEntre(actor.posicion, tile.posicion) > 1) return 'It\'s too far away.';
	if (tile.actor && tile.actor !== actor) return `The ${ tile.actor.nombreComp?.nombre ?? tile.actor.id } is in the way.`;
	return undefined;
}

/**
 * Rearma el lazo disparado (TRP-1): vuelve a ser el de `rearma` y cuenta las horas desde ahora (`Tile.cambioEn`). Un turno; emite `rearmar`.
 * Devuelve `false` (no lo consume) si no puede.
 */
export default (actor: Entidad, tile: Tile): boolean => {
	if (motivoParaNoRearmar(actor, tile)) return false;
	tile.feature = Definiciones.obtener(tile.feature.rearma);
	refrescarVisionDelJugador(tile, actor.flags.has('JUGADOR') ? actor : undefined);
	Eventos.emitir('rearmar', { actor, tile });
	return true;
};
