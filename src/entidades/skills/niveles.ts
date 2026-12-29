/**
 * La curva de las skills (spec `specs/archivo/12-skills-y-practica.md`): el nivel se deduce de la experiencia, así que nunca se
 * contradicen. Sin dependencias: la usan `Stats` (por las bonificaciones) y `Skills`.
 */

/** Ninguna skill pasa de este nivel. */
export const NIVEL_MAXIMO_DE_SKILL = 10;

/**
 * La experiencia que hace falta para llegar al nivel: `16 × n² × (n + 1)` (32 para el 1, 192 para el 2, 2400 para el 5, 17 600 para el 10). Con lo que
 * hace un jugador por día (`tests/balance/ritmo.ts`), el 5 lleva dos meses y el 10, más de un año (BPR de `specs/archivo/64-balance-del-combate.md`).
 */
export function experienciaParaNivel(nivel: number): number {
	return 16 * nivel * nivel * (nivel + 1);
}

/** El mayor nivel (hasta el máximo) cuya experiencia no pasa de `experiencia`. */
export function nivelDeExperiencia(experiencia: number): number {
	let nivel = 0;
	while (nivel < NIVEL_MAXIMO_DE_SKILL && experienciaParaNivel(nivel + 1) <= experiencia) {
		nivel++;
	}
	return nivel;
}
