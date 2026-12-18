/**
 * La curva de las skills (spec `specs/archivo/12-skills-y-practica.md`): el nivel se deduce de la experiencia, así que nunca se
 * contradicen. Sin dependencias: la usan `Stats` (por las bonificaciones) y `Skills`.
 */

/** Ninguna skill pasa de este nivel. */
export const NIVEL_MAXIMO_DE_SKILL = 10;

/** La experiencia que hace falta para llegar al nivel: `10 × n × (n + 1)` (20 para el 1, 60 para el 2, 1100 para el 10). */
export function experienciaParaNivel(nivel: number): number {
	return 10 * nivel * (nivel + 1);
}

/** El mayor nivel (hasta el máximo) cuya experiencia no pasa de `experiencia`. */
export function nivelDeExperiencia(experiencia: number): number {
	let nivel = 0;
	while (nivel < NIVEL_MAXIMO_DE_SKILL && experienciaParaNivel(nivel + 1) <= experiencia) {
		nivel++;
	}
	return nivel;
}
