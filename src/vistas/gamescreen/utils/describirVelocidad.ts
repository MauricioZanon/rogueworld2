import type Entidad from '../../../entidades/Entidad';
import { VELOCIDAD_BASE } from '../../../entidades/stats/derivados';
import { Stats } from '../../../entidades/stats/stats';

/** La velocidad de los actores en palabras (VEL-2 de `specs/archivo/49-stamina-encumbrance-y-velocidad.md`): el jugador no ve sus números. */

/** Con esta diferencia de velocidad o más, se nota. */
const DIFERENCIA_VISIBLE = 10;
/** Desde esta velocidad no se le escapa ni corriendo: correr, el doble de rápido, dura poco. */
const VELOCIDAD_MUY_RAPIDA = 150;

/** Si el actor es más rápido o más lento que el jugador ahora (con lo que carga y sus efectos): `fast`, `slow` o, parecido, nada. */
export function velocidadComparada(actor: Entidad, jugador: Entidad): 'fast' | 'slow' | null {
	const diferencia = Stats.valor(actor, 'velocidad') - Stats.valor(jugador, 'velocidad');
	if (Math.abs(diferencia) < DIFERENCIA_VISIBLE) return null;
	return diferencia > 0 ? 'fast' : 'slow';
}

/** La velocidad de su especie, para la enciclopedia; nada si es la de una persona. */
export function velocidadDeLaEspecie(criatura: Entidad): string | undefined {
	const velocidad = criatura.movimientoComp?.velocidad ?? VELOCIDAD_BASE;
	if (velocidad >= VELOCIDAD_MUY_RAPIDA) return 'Very fast: you can\'t outrun it.';
	if (velocidad > VELOCIDAD_BASE) return 'Fast: it can catch up with you.';
	if (velocidad < VELOCIDAD_BASE) return 'Slow: you can walk away from it.';
	return undefined;
}
