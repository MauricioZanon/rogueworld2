import { distanciaEntre } from '../../mapa/Posicion';
import type Entidad from '../Entidad';
import { nombreDe } from '../monturas';
import { desvincular, jefeDe, motivoParaNoUnirse, vincular } from '../seguidores';

/**
 * Las acciones sobre los seguidores (spec `specs/66-seguidores.md`). Cada una es un turno; si no se puede, devuelve `false` sin hacer nada. Las
 * órdenes no son acciones: `ordenar` (`seguidores.ts`) no gasta el turno.
 */

/** El actor empieza a seguir al jefe (SEG-5). */
export function unirse(actor: Entidad, jefe: Entidad): boolean {
	if (motivoParaNoUnirse(actor, jefe)) return false;
	vincular(actor, jefe);
	return true;
}

/** Por qué el jefe no puede despedirlo (SEG-5), o `undefined`: no lo sigue o no está al lado. */
export function motivoParaNoDespedir(jefe: Entidad, actor: Entidad): string | undefined {
	if (jefeDe(actor) !== jefe) return `The ${ nombreDe(actor) } doesn't follow you.`;
	if (!actor.posicion || !jefe.posicion || distanciaEntre(jefe.posicion, actor.posicion) > 1) return `You have to be next to the ${ nombreDe(actor) }.`;
	return undefined;
}

/** El jefe lo despide (SEG-5). */
export function despedir(jefe: Entidad, actor: Entidad): boolean {
	if (motivoParaNoDespedir(jefe, actor)) return false;
	desvincular(actor, 'despedido');
	return true;
}
