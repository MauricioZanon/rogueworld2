import { ATRIBUTOS } from '../../entidades/stats/tipos';
import { esquemaId } from './definiciones';
import { z } from './zod';

const textoNoVacio = z.string().regex(/\S/, { error: 'no puede estar vacío' });

/** La diferencia elegida con la base de cada atributo (`{ STR: 2 }`): enteros distintos de 0. */
export const esquemaAtributosElegidos = z.partialRecord(
	z.enum(ATRIBUTOS),
	z.number().int().refine((valor) => valor !== 0, { error: 'no puede ser 0' })
);

/**
 * Un personaje armado de `personajes.json` (spec `specs/archivo/28-creacion-de-personaje.md`, CRD-3): una elección completa, lista para jugar.
 * Que sea una elección válida (los puntos, las exclusiones) lo verifica un test.
 */
export const esquemaPersonaje = z.strictObject({
	/** Único entre los personajes armados. */
	id: esquemaId,
	/** El arquetipo (`soldier`), en minúscula: la interfaz la pone en mayúscula al principio de una línea. */
	nombre: textoNoVacio,
	/** Cómo se juega, en una frase para el jugador. */
	descripcion: textoNoVacio,
	raza: esquemaId,
	trasfondo: esquemaId,
	atributos: esquemaAtributosElegidos.optional(),
	traits: z.array(esquemaId).optional(),
	/** El que se recomienda para empezar: a lo sumo uno. */
	recomendado: z.literal(true).optional(),
});

export type DatosPersonaje = z.infer<typeof esquemaPersonaje>;
