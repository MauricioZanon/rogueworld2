import { distanciaEntre } from '../../mapa/Posicion';
import { caidosEn, quemarCaidos } from '../../mapa/caidos';
import Tile from '../../mapa/Tile';
import { Eventos } from '../../utils/eventos/Eventos';
import Entidad from '../Entidad';
import { Fuego, seMojaElFuego } from '../fuego/Fuego';
import { SIN_CON_QUE_ENCENDER, tieneConQueEncender } from '../luces';

/**
 * Por qué el actor no puede prenderle fuego al tile (FUE-3 de `specs/archivo/16-luz-y-fuego.md`), o `undefined` si puede: tiene
 * que estar al lado, el tile tiene que poder arder (o tener un cadáver que se va a levantar: CRR-4 de `specs/archivo/61-criaturas.md`) y el
 * actor, tener con qué encender.
 */
export function motivoParaNoIncendiar(actor: Entidad, tile: Tile): string | undefined {
	if (distanciaEntre(actor.posicion, tile.posicion) !== 1) return 'It\'s too far away.';
	if (!Fuego.puedeArder(tile) && !caidosEn(tile).length) return 'That won\'t burn.';
	// TIEE-2 de `specs/archivo/31-clima-y-temperatura.md`.
	if (seMojaElFuego(tile)) return 'It\'s too wet to start a fire.';
	if (!tieneConQueEncender(actor)) return SIN_CON_QUE_ENCENDER;
	return undefined;
}

/**
 * Le prende fuego a un tile adyacente que puede arder (un turno). Devuelve `false` (no consume el turno) si no puede
 * (`motivoParaNoIncendiar`). Avisa por `Eventos` (`incendiar`, y `fuegoPrendido` desde `Fuego.prender`).
 */
export default (actor: Entidad, tile: Tile): boolean => {
	if (motivoParaNoIncendiar(actor, tile)) {
		return false;
	}
	quemarCaidos(tile);
	if (Fuego.prender(tile)) Eventos.emitir('incendiar', { actor, tile });
	return true;
};
