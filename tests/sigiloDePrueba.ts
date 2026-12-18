import Entidad from '../src/entidades/Entidad';
import { SOSPECHA_MAXIMA } from '../src/entidades/sigilo';

/**
 * Para los tests de antes del sigilo (spec `specs/archivo/39-sigilo.md`), en los que un NPC tranquilo que ve al jugador lo descubre en el
 * acto: los NPC ya lo descubrieron (sospecha al máximo), así que lo tratan como a cualquier enemigo a la vista y un golpe del
 * jugador no es a traición. Devuelve el primero, para encadenar.
 */
export function yaLoDescubrio<T extends Entidad>(npc: T, ...otros: Entidad[]): T {
	[npc, ...otros].forEach((actor) => {
		actor.aiComp.sospecha = SOSPECHA_MAXIMA;
	});
	return npc;
}
