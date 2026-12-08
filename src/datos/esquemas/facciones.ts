import { esquemaId } from './definiciones';
import { z } from './zod';

/** Cómo trata una facción a otra. La relación entre dos facciones es la más hostil de las dos actitudes. */
export const ACTITUDES = ['aliado', 'neutral', 'hostil'] as const;

export const esquemaActitud = z.enum(ACTITUDES, {
	error: (problema) => `actitud desconocida: ${ String(problema.input) } (se esperaba ${ ACTITUDES.join(', ') })`,
});

/** Una facción de `facciones.json`. */
export const esquemaFaccion = z.strictObject({
	/** Lo usan el campo `faccion` de los actores y las `relaciones` de las otras facciones. */
	id: esquemaId,
	/** Nombre visible: solo se muestra. */
	nombre: z.string().regex(/\S/, { error: 'no puede estar vacío' }),
	/** La actitud hacia las facciones que no están en `relaciones` (y hacia los actores sin facción). Sin el campo, `neutral`. */
	actitudPorDefecto: esquemaActitud.optional(),
	/** La actitud hacia otras facciones, por id. */
	relaciones: z.record(esquemaId, esquemaActitud).optional(),
});

export type Actitud = z.infer<typeof esquemaActitud>;
export type DatosFaccion = z.infer<typeof esquemaFaccion>;
