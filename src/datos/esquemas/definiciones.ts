import { Tipo } from '../../entidades/Tipos';
import { FLAGS } from '../../types/types';
import { esquemaIA, esquemaMovimiento, esquemaNombre, esquemaRender, esquemaStats, esquemaVision } from './componentes';
import { z } from './zod';

/** Formato de los ids de las definiciones: minúsculas, dígitos y guiones bajos, empezando por una letra. */
export const FORMATO_ID = /^[a-z][a-z0-9_]*$/;

export const esquemaId = z.string().regex(FORMATO_ID, { error: `formato inválido (se esperaba ${ FORMATO_ID.source })` });

const esquemaFlags = z.array(z.enum(FLAGS, {
	error: (problema) => `flag desconocido: ${ String(problema.input) }`,
}));

/** Los campos que tiene toda definición. */
const camposComunes = {
	/** Identifica a la definición: lo usan `crearEntidad`, `obtenerDefinicion` y las referencias entre definiciones. */
	id: esquemaId,
	nombreComp: esquemaNombre,
	renderComp: esquemaRender,
	/** Sin flags equivale a `[]`. */
	flags: esquemaFlags.optional(),
};

export const esquemaTerreno = z.strictObject({
	...camposComunes,
	tipo: z.literal(Tipo.TERRENO),
	/** Id del terreno en que se convierte al excavarlo: tiene que ser un terreno con el flag `PISO`. */
	pisoEquivalente: esquemaId.optional(),
});

export const esquemaFeature = z.strictObject({
	...camposComunes,
	tipo: z.literal(Tipo.FEATURE),
});

export const esquemaActor = z.strictObject({
	...camposComunes,
	tipo: z.literal(Tipo.ACTOR),
	statsComp: esquemaStats.optional(),
	visionComp: esquemaVision.optional(),
	aiComp: esquemaIA.optional(),
	movimientoComp: esquemaMovimiento.optional(),
});

const TIPOS_DEFINIDOS = [Tipo.TERRENO, Tipo.FEATURE, Tipo.ACTOR];

/** Cualquier definición: el campo `tipo` decide con qué esquema se valida el resto. */
export const esquemaDefinicion = z.discriminatedUnion('tipo', [esquemaTerreno, esquemaFeature, esquemaActor], {
	error: (problema) => problema.code === 'invalid_union'
		? `inválido: se esperaba ${ TIPOS_DEFINIDOS.join(', ') }`
		: undefined,
});

export type DefinicionTerreno = z.infer<typeof esquemaTerreno>;
export type DefinicionFeature = z.infer<typeof esquemaFeature>;
export type DefinicionActor = z.infer<typeof esquemaActor>;
export type Definicion = z.infer<typeof esquemaDefinicion>;
