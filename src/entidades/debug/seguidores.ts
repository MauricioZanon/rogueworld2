import type Entidad from '../Entidad';
import { jefeDe, LEALTAD_MAXIMA, vincular } from '../seguidores';

export { LEALTAD_MAXIMA };

/** Los seguidores desde el menú de debug (SEI-6 de `specs/archivo/66-seguidores.md`). */

/** Por qué no lo puede unir, o `undefined`: el debug no mira el cupo, la facción ni el precio. */
export function motivoParaUnirSinReglas(actor: Entidad, jefe: Entidad): string | undefined {
	if (actor === jefe || !actor.aiComp) return 'It has no AI.';
	return jefeDe(actor) ? 'It already follows someone.' : undefined;
}

export function unirSinReglas(actor: Entidad, jefe: Entidad): void {
	if (!motivoParaUnirSinReglas(actor, jefe)) vincular(actor, jefe);
}

/** Le fija la lealtad, de 1 al máximo: en 0 se iría. */
export function fijarLealtad(actor: Entidad, lealtad: number): void {
	if (actor.seguidor) actor.seguidor.lealtad = Math.max(1, Math.min(LEALTAD_MAXIMA, lealtad));
}
