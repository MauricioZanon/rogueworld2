import { NIVEL_MAXIMO_DE_SKILL } from '../../entidades/skills/niveles';
import { esquemaItemInicial } from './componentes';
import { esquemaId } from './definiciones';
import { z } from './zod';

const textoNoVacio = z.string().regex(/\S/, { error: 'no puede estar vacío' });

/**
 * Un trasfondo de `trasfondos.json` (spec `specs/archivo/28-creacion-de-personaje.md`, CRD-1): lo que hacía el personaje antes de empezar.
 * No es una definición de entidad: no tiene `tipo` ni hereda. Los items y las skills se dan al crear al personaje; las
 * recetas se deducen del trasfondo en cada lectura (ver `entidades/trasfondos/trasfondos.ts`): solo el id es estado del actor.
 */
export const esquemaTrasfondo = z.strictObject({
	/** Único entre los trasfondos. */
	id: esquemaId,
	/** Lo que se muestra (`hunter`), en minúscula: la interfaz la pone en mayúscula al principio de una línea. */
	nombre: textoNoVacio,
	/** Qué es, en una frase para el jugador. */
	descripcion: textoNoVacio,
	/** Los items que lleva en el inventario, después de los de su definición: un id o `{ id, cantidad }` (apilables si es más de 1). */
	items: z.array(z.union([z.string(), esquemaItemInicial])).optional(),
	/** Los items que empieza llevando puestos: equipables y sin compartir ranura. */
	equipo: z.array(z.string()).optional(),
	/** El nivel con que empieza en cada skill, por id: se suma al de la raza. */
	skills: z.record(esquemaId, z.number().int().min(1).max(NIVEL_MAXIMO_DE_SKILL)).optional(),
	/** Las recetas que conoce por su trasfondo, por id (no se guardan: se deducen). */
	recetas: z.array(esquemaId).optional(),
	/** Los hechizos que conoce por su trasfondo, por id (spec `specs/archivo/35-aprender-hechizos.md`, CONH-1; no se guardan: se deducen). */
	hechizos: z.array(esquemaId)
		.refine((ids) => new Set(ids).size === ids.length, { error: 'un hechizo repetido' })
		.optional(),
});

export type DatosTrasfondo = z.infer<typeof esquemaTrasfondo>;
