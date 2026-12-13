import { FABRICAS_DE_LOCACIONES } from '../../mapa/locaciones/nombresDeFabricas';
import { esquemaColor } from './componentes';
import { esquemaId } from './definiciones';
import { z } from './zod';

const textoNoVacio = z.string().regex(/\S/, { error: 'no puede estar vacío' });

const chunks = z.number().int().min(0);

/** A qué distancia del inicio aparece, en chunks (Chebyshev): los dos extremos incluidos; sin uno, sin límite de ese lado. */
const esquemaDistancia = z.strictObject({
	min: chunks.optional(),
	max: chunks.optional(),
}).refine(({ min, max }) => min === undefined || max === undefined || min <= max, { error: 'el mínimo no puede ser mayor que el máximo', path: ['min'] });

/** Cómo se ve una locación en el mapa del mundo (spec `specs/archivo/mapa-del-mundo.md`, MAPD-2): una letra (no depende del color) y su color. */
const esquemaMapaDeLaLocacion = z.strictObject({
	simbolo: z.string().regex(/^[A-Za-z]$/, { error: 'tiene que ser una sola letra' }),
	color: esquemaColor,
});

/**
 * Un tipo de locación de `locaciones.json` (spec `specs/archivo/locaciones-procedurales.md`, LOCD-1). No es una definición de entidad: no
 * tiene `tipo` ni hereda.
 */
export const esquemaLocacion = z.strictObject({
	id: esquemaId,
	/** Lo que se muestra (`goblin cave`), en minúscula: la interfaz la pone en mayúscula al principio de una línea. */
	nombre: textoNoVacio,
	/** Qué es, en una frase para el jugador. */
	descripcion: textoNoVacio,
	/** Quién la construye: el código de `mapa/locaciones/fabricas.ts`. */
	fabrica: z.enum(FABRICAS_DE_LOCACIONES),
	/** Su peso entre los tipos que pueden ir en una región. */
	peso: z.number().positive(),
	/** Hasta cuántos tiles de su centro (Chebyshev, en x e y) se la nombra en el sidebar. */
	radio: z.number().int().positive(),
	/** Los biomas de la zona de su centro en que aparece. Sin `biomas`, en cualquiera. */
	biomas: z.array(esquemaId).min(1, { error: 'tiene que haber al menos un bioma (sin biomas: en cualquiera)' }).optional(),
	distancia: esquemaDistancia.optional(),
	/** Cómo se ve en el mapa del mundo (spec `specs/archivo/mapa-del-mundo.md`, MAPD-2). */
	mapa: esquemaMapaDeLaLocacion,
});

export type DatosLocacion = z.infer<typeof esquemaLocacion>;
