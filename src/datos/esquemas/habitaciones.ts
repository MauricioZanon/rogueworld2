import { esquemaId } from './definiciones';
import { z } from './zod';

/** El lado máximo del interior de una habitación, en tiles. */
export const LADO_MAXIMO = 11;

const lado = z.number().int().min(1).max(LADO_MAXIMO);

/**
 * Una forma de habitación del dungeon de `habitaciones.json` (spec `specs/archivo/47-variantes-de-locaciones.md`, FOR-1): su dibujo o un rango
 * de tamaños. No tiene nombre visible. Lo que no se puede decir acá (que los pisos estén conectados) lo valida
 * `cargarHabitaciones`.
 */
export const esquemaHabitacion = z.strictObject({
	id: esquemaId,
	/** Su peso entre las demás formas. */
	peso: z.number().positive(),
	/** El dibujo del interior, una línea por fila: `.` piso, `#` una columna o un bloque macizo, espacio lo de afuera. */
	planta: z.array(z.string()
		.regex(/^[.# ]*$/, { error: 'solo puede tener "." (piso), "#" (macizo) y espacios (afuera)' })
		.max(LADO_MAXIMO, { error: `no puede tener más de ${ LADO_MAXIMO } tiles de ancho` }))
		.max(LADO_MAXIMO, { error: `no puede tener más de ${ LADO_MAXIMO } tiles de alto` })
		.optional(),
	/** Un rectángulo, con cada lado del interior al azar entre estos dos (incluidos). */
	lados: z.strictObject({ min: lado, max: lado })
		.refine(({ min, max }) => min <= max, { error: 'el mínimo no puede ser mayor que el máximo', path: ['min'] })
		.optional(),
}).refine(({ planta, lados }) => (planta === undefined) !== (lados === undefined), { error: 'tiene que tener planta o lados, y no los dos' });

export type DatosHabitacion = z.infer<typeof esquemaHabitacion>;
