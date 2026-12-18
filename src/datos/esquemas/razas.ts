import { NIVEL_MAXIMO_DE_SKILL } from '../../entidades/skills/niveles';
import { esquemaModificador } from './componentes';
import { esquemaId } from './definiciones';
import { esquemaRelacion } from './facciones';
import { z } from './zod';

/** Lo más largo que puede ser el nombre de un personaje (CRC-4 de `specs/archivo/28-creacion-de-personaje.md`). */
export const MAXIMO_DE_LETRAS_DEL_NOMBRE = 20;

const textoNoVacio = z.string().regex(/\S/, { error: 'no puede estar vacío' });

/** Un modificador de la raza: como los de los efectos, pero que cambie algo (ni una suma de 0 ni un multiplicador de 0). */
export const esquemaModificadorDeRaza = esquemaModificador.superRefine((modificador, contexto) => {
	if (modificador.valor === 0) {
		contexto.addIssue({ code: 'custom', path: ['valor'], message: 'no puede ser 0' });
	}
});

/**
 * Una raza de `razas.json` (spec `specs/archivo/26-razas.md`, RAD-1). No es una definición de entidad: no tiene `tipo` ni hereda.
 * Lo que da se calcula en cada lectura (ver `entidades/razas/razas.ts`): solo el id de la raza es estado del actor.
 */
export const esquemaRaza = z.strictObject({
	/** Único entre las razas. La fuente de sus modificadores es `raza:<id>`. */
	id: esquemaId,
	/** Lo que se muestra (`dwarf`), en minúscula: la interfaz la pone en mayúscula al principio de una línea. */
	nombre: textoNoVacio,
	/** Qué es, en una frase para el jugador. */
	descripcion: textoNoVacio,
	/** Lo que cambia en los stats: lo natural del personaje (no lleva marca de cambio en la interfaz). */
	modificadores: z.array(esquemaModificadorDeRaza).optional(),
	/** El nivel con que empieza en cada skill, por id (al crear al actor recibe esa experiencia). */
	skills: z.record(esquemaId, z.number().int().min(1).max(NIVEL_MAXIMO_DE_SKILL)).optional(),
	/** Lo que multiplica el ritmo al que crece cada necesidad, por id. 0: la raza no la tiene. */
	necesidades: z.record(esquemaId, z.number().nonnegative()).optional(),
	/** La relación de cada facción, por id, con los de esta raza (de −100 a 100): reemplaza a la que tendría con su facción. */
	relaciones: z.record(esquemaId, esquemaRelacion).optional(),
	/** Sus traits innatos, por id (`traits.json`, spec `specs/archivo/27-traits.md`, TRD-2): los tiene todo actor de la raza, sin elegirlos. */
	traits: z.array(esquemaId).optional(),
	/** Nombres de ejemplo para el personaje (spec `specs/archivo/28-creacion-de-personaje.md`, CRD-4): el propuesto y el aleatorio salen de acá. */
	nombres: z.array(z.string().regex(/\S/, { error: 'no puede estar vacío' }).max(MAXIMO_DE_LETRAS_DEL_NOMBRE)).optional(),
});

export type DatosRaza = z.infer<typeof esquemaRaza>;
