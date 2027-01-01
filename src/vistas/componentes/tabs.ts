import type { Tecla } from '../gamescreen/controllers/teclas';

/** La tecla que cambia de pestaña en las ventanas que tienen: con shift, hacia atrás. */
export const TECLA_PESTAÑA: Tecla = 'Tab';

/** Cuánto moverse entre las pestañas: a la siguiente o a la anterior. */
export type PasoDePestaña = 1 | -1;

/** Hacia dónde cambia de pestaña la tecla (MEN-1 de `specs/mejoras-menores.md`): Tab, a la siguiente; Shift+Tab, a la anterior; otra, `null`. */
export function pasoDePestaña(tecla: Tecla, { shiftKey }: Pick<KeyboardEvent, 'shiftKey'>): PasoDePestaña | null {
	if (tecla !== TECLA_PESTAÑA) return null;
	return shiftKey ? -1 : 1;
}

/** El índice de la pestaña a ese paso de la actual, dando la vuelta. Si la actual no está (-1), la primera o la última. */
export function indiceAlPaso(actual: number, cantidad: number, paso: PasoDePestaña): number {
	if (actual < 0) return paso > 0 ? 0 : cantidad - 1;
	return (actual + paso + cantidad) % cantidad;
}

/** La pestaña a ese paso de la actual, dando la vuelta. */
export function pestañaAlPaso<T>(pestañas: readonly T[], actual: T, paso: PasoDePestaña): T {
	return pestañas[indiceAlPaso(pestañas.indexOf(actual), pestañas.length, paso)];
}
