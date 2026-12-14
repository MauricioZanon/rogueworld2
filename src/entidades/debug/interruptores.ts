import type Entidad from '../Entidad';

/**
 * Los interruptores del menú de debug (spec `specs/archivo/menu-de-debug.md`, DBG-7) que son de la lógica: no son estado de la
 * partida, no se guardan y `reiniciarEstadoDePartida` los apaga. Sin dependencias, para que lo usen las acciones sin
 * ciclos de imports.
 */
let invulnerable = false;

/** Si está prendida la invulnerabilidad del jugador (DBGJ-3). */
export function invulnerabilidadPrendida(): boolean {
	return invulnerable;
}

export function usarInvulnerabilidad(valor: boolean): void {
	invulnerable = valor;
}

/** Si el actor es el jugador con la invulnerabilidad prendida: no muere y sus necesidades no crecen. */
export function esInvulnerable(actor: Entidad): boolean {
	return invulnerable && !!actor.flags?.has('JUGADOR');
}

/**
 * Después de dañarlo: si es invulnerable y el daño lo mataría, lo deja en 1 de vida (DBGJ-3). Devuelve si lo salvó. Lo
 * llaman los que restan vida (`golpear`, `Lanzar`, `Efectos`) antes de decidir si muere.
 */
export function salvarAlInvulnerable(actor: Entidad): boolean {
	const salud = actor.statsComp?.salud;
	if (!salud || salud.actual > 0 || !esInvulnerable(actor)) return false;
	salud.actual = 1;
	return true;
}
