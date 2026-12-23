import { NIVEL_MAXIMO } from '../../mapa/nivelDelMundo';
import { z } from './zod';

const nivel = z.number().int().min(1).max(NIVEL_MAXIMO);

/**
 * En qué niveles del mundo aparece algo (spec `specs/archivo/57-niveles-del-mundo.md`): los dos extremos incluidos; sin `min`, desde el 1; sin
 * `max`, hasta `NIVEL_MAXIMO`.
 */
export const esquemaNiveles = z.strictObject({
	min: nivel.optional(),
	max: nivel.optional(),
}).refine(({ min = 1, max = NIVEL_MAXIMO }) => min <= max, { error: 'el mínimo no puede ser mayor que el máximo', path: ['min'] });

export type DatosNiveles = z.infer<typeof esquemaNiveles>;

/** Si ese nivel está entre los de los datos. Sin `niveles`, cualquiera. */
export function aceptaNivel(niveles: DatosNiveles | undefined, buscado: number): boolean {
	const { min = 1, max = NIVEL_MAXIMO } = niveles ?? {};
	return buscado >= min && buscado <= max;
}
