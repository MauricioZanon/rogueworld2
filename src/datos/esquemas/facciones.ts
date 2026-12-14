import { esquemaId } from './definiciones';
import { z } from './zod';

/** Cómo trata una facción a otra: sale del número de la relación (`actitudDeValor` en `entidades/Facciones.ts`). */
export const ACTITUDES = ['aliado', 'neutral', 'hostil'] as const;

export const esquemaActitud = z.enum(ACTITUDES, {
	error: (problema) => `actitud desconocida: ${ String(problema.input) } (se esperaba ${ ACTITUDES.join(', ') })`,
});

/** El rango de una relación y de una reputación (spec `specs/archivo/reputacion-bidireccional.md`). */
export const RELACION_MINIMA = -100;
export const RELACION_MAXIMA = 100;

/** El número de una relación: un entero de −100 a 100. Con −30 o menos, hostil; con 30 o más, aliado. */
export const esquemaRelacion = z.number().int().min(RELACION_MINIMA).max(RELACION_MAXIMA);

/** Una facción de `facciones.json`. */
export const esquemaFaccion = z.strictObject({
	/** Lo usan el campo `faccion` de los actores y las `relaciones` de las otras facciones. */
	id: esquemaId,
	/** Nombre visible: solo se muestra. */
	nombre: z.string().regex(/\S/, { error: 'no puede estar vacío' }),
	/** La relación con las facciones con las que no hay un valor (y con los actores sin facción). Sin el campo, 0. */
	relacionPorDefecto: esquemaRelacion.optional(),
	/**
	 * La relación con otras facciones, por id. Es una sola por par: se escribe en cualquiera de las dos facciones, y si está
	 * en las dos tiene que ser la misma.
	 */
	relaciones: z.record(esquemaId, esquemaRelacion).optional(),
	/** Si no mira la reputación: su relación con cada facción es siempre la de los datos (los no muertos, los depredadores). */
	implacable: z.boolean().optional(),
});

export type Actitud = z.infer<typeof esquemaActitud>;
export type DatosFaccion = z.infer<typeof esquemaFaccion>;
