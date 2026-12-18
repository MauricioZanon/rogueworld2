import { esquemaFlags, esquemaId } from './definiciones';
import { esquemaModificadorDeRaza } from './razas';
import { z } from './zod';

const textoNoVacio = z.string().regex(/\S/, { error: 'no puede estar vacío' });

/**
 * Un trait de `traits.json` (spec `specs/archivo/27-traits.md`, TRD-1). No es una definición de entidad: no tiene `tipo` ni hereda. Lo
 * que da se calcula en cada lectura (ver `entidades/traits/traits.ts`): solo los ids elegidos son estado del actor.
 */
export const esquemaTrait = z.strictObject({
	/** Único entre los traits. La fuente de sus modificadores es `trait:<id>`. */
	id: esquemaId,
	/** Lo que se muestra (`hawk eye`), en minúscula: la interfaz la pone en mayúscula al principio de una línea. */
	nombre: textoNoVacio,
	/** Qué es, en una frase para el jugador. */
	descripcion: textoNoVacio,
	/** Positivo: cuesta esos puntos; negativo: los da (un defecto). Nunca 0. */
	costo: z.number().int().refine((costo) => costo !== 0, { error: 'no puede ser 0' }),
	/** Lo que cambia en los stats: lo natural del personaje, como lo de la raza (no lleva marca de cambio en la interfaz). */
	modificadores: z.array(esquemaModificadorDeRaza).optional(),
	/** Lo que multiplica el ritmo al que crece cada necesidad, por id (se multiplica con el de la raza). 0: no la tiene. */
	necesidades: z.record(esquemaId, z.number().nonnegative()).optional(),
	/** Los flags que le agrega al actor. */
	agregaFlags: esquemaFlags.optional(),
	/** Los flags que le quita al actor (`LEE`: el analfabeto). */
	quitaFlags: esquemaFlags.optional(),
	/** Los traits con los que no se puede tener. La exclusión vale en los dos sentidos: basta con ponerla en uno. */
	excluye: z.array(esquemaId).optional(),
	/** Las únicas razas que lo pueden tener. */
	razas: z.array(esquemaId).optional(),
	/** Las razas que no lo pueden tener. */
	excluyeRazas: z.array(esquemaId).optional(),
});

export type DatosTrait = z.infer<typeof esquemaTrait>;
