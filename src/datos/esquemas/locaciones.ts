import { FABRICAS_DE_LOCACIONES } from '../../mapa/locaciones/nombresDeFabricas';
import { esquemaProfundidades } from './biomas';
import { esquemaColor } from './componentes';
import { esquemaId } from './definiciones';
import { esquemaNiveles } from './niveles';
import { z } from './zod';

const textoNoVacio = z.string().regex(/\S/, { error: 'no puede estar vacío' });

const chunks = z.number().int().min(0);

/** A qué distancia del inicio aparece, en chunks (Chebyshev): los dos extremos incluidos; sin uno, sin límite de ese lado. */
const esquemaDistancia = z.strictObject({
	min: chunks.optional(),
	max: chunks.optional(),
}).refine(({ min, max }) => min === undefined || max === undefined || min <= max, { error: 'el mínimo no puede ser mayor que el máximo', path: ['min'] });

/** Cómo se ve una locación en el mapa del mundo (spec `specs/archivo/33-mapa-del-mundo.md`, MAPD-2): una letra (no depende del color) y su color. */
const esquemaMapaDeLaLocacion = z.strictObject({
	simbolo: z.string().regex(/^[A-Za-z]$/, { error: 'tiene que ser una sola letra' }),
	color: esquemaColor,
});

/**
 * El rumor de una locación (LPI-1 de `specs/archivo/62-locaciones-por-nivel.md`): `dicho`, lo que va después de `They say` y antes de la dirección (`a troll
 * lairs in the mire`), y `pista`, la frase que cuenta cómo pasar su barrera o por qué ir (`Fire is the only thing it fears.`).
 */
const esquemaRumor = z.strictObject({
	dicho: textoNoVacio,
	pista: z.string().regex(/^[A-Z].*[.!]$/, { error: 'tiene que ser una frase: con mayúscula y punto final' }),
});

/** Los items que hay adentro de cada contenedor que esparce una variante. */
const esquemaItemEsparcido = z.strictObject({ id: esquemaId, cantidad: z.number().int().min(1).optional() });

/**
 * Un cambio de una variante (spec `specs/archivo/47-variantes-de-locaciones.md`, VARD-1): lo aplica `mapa/locaciones/aplicarContenido.ts` sobre la
 * locación ya construida.
 */
const esquemaCambio = z.discriminatedUnion('tipo', [
	z.strictObject({
		tipo: z.literal('inundar'),
		/** Qué parte de los pisos queda bajo el agua, como máximo. */
		parte: z.number().positive().max(0.6),
	}),
	z.strictObject({
		tipo: z.literal('cortar'),
		/** Lo que tapa el paso: un terreno intransitable que se puede despejar (`rubble`, `brambles`). */
		terreno: esquemaId,
		/** Cuántos pasos tapa, como máximo. */
		cortes: z.number().int().min(1),
	}),
	z.strictObject({
		tipo: z.literal('esparcir'),
		feature: esquemaId,
		cantidad: z.number().int().min(1),
		/** Dónde: en pisos secos (por defecto) o en el agua poco profunda. */
		en: z.enum(['piso', 'agua']).optional(),
		/** Lo que hay adentro de cada una, si es un contenedor. */
		items: z.array(esquemaItemEsparcido).min(1, { error: 'tiene que haber al menos un item (sin items: vacío)' }).optional(),
	}),
	z.strictObject({
		/** Una escalera al segundo subsuelo, lo más al fondo posible (SUD-2 de `specs/archivo/63-subsuelo-profundo.md`). */
		tipo: z.literal('bajar'),
	}),
]);

/** Quién vive en una locación (VARD-1): los de la fábrica, multiplicados por `factor`, y los `extra`. */
const esquemaHabitantes = z.strictObject({
	/** Multiplica los enemigos que pone la fábrica, hacia arriba: 0, ninguno. Por defecto, 1. */
	factor: z.number().min(0).optional(),
	extra: z.array(z.strictObject({
		/** Un actor. */
		id: esquemaId.optional(),
		/** O la facción de unos grupos de `encuentros.json` (NVF-3 de `specs/archivo/57-niveles-del-mundo.md`), del nivel de la locación. */
		encuentro: esquemaId.optional(),
		/** Cuántos actores o cuántos grupos, en una locación de nivel 1. */
		cantidad: z.number().int().min(0),
		/** Cuántos más por cada nivel después del primero. */
		porNivel: z.number().int().min(0).optional(),
		/** En cualquier piso (por defecto) o en el fondo de la locación. */
		donde: z.enum(['cualquiera', 'fondo']).optional(),
	}).refine(({ id, encuentro }) => (id === undefined) !== (encuentro === undefined), { error: 'tiene que tener un id o un encuentro, uno solo' })).min(1, { error: 'tiene que haber al menos uno (sin extra: ninguno)' }).optional(),
});

/** Lo que una locación tiene de más sobre lo que construye su fábrica: el de una variante o, sin ella, el de su tipo. */
const camposDeContenido = {
	/** Los cambios en el terreno, en orden. */
	cambios: z.array(esquemaCambio).min(1, { error: 'tiene que haber al menos un cambio (sin cambios: ninguno)' }).optional(),
	habitantes: esquemaHabitantes.optional(),
};

/** Una variante de un tipo de locación (VARD-1): la misma fábrica, con otro terreno y otros habitantes. */
export const esquemaVariante = z.strictObject({
	/** Su nombre en `snake_case`: no se repite entre las variantes ni con los tipos. */
	id: esquemaId,
	/** Lo que se muestra cuando el jugador la conoce (`flooded cave`), en minúscula. */
	nombre: textoNoVacio,
	descripcion: textoNoVacio,
	/** Su peso entre las variantes de su tipo. */
	peso: z.number().positive(),
	/** De qué nivel (por su distancia al inicio) puede ser la locación (SUD-2 de `specs/archivo/63-subsuelo-profundo.md`). Sin el campo, de cualquiera. */
	niveles: esquemaNiveles.optional(),
	...camposDeContenido,
});

/**
 * Un tipo de locación de `locaciones.json` (spec `specs/archivo/30-locaciones-procedurales.md`, LOCD-1). No es una definición de entidad: no
 * tiene `tipo` ni hereda.
 */
export const esquemaLocacion = z.strictObject({
	id: esquemaId,
	/** Lo que se muestra (`old dungeon`), en minúscula: la interfaz la pone en mayúscula al principio de una línea. */
	nombre: textoNoVacio,
	/** Qué es, en una frase para el jugador. */
	descripcion: textoNoVacio,
	/** Quién la construye: el código de `mapa/locaciones/fabricas.ts`. */
	fabrica: z.enum(FABRICAS_DE_LOCACIONES),
	/** Su peso entre los tipos que pueden ir en una región. */
	peso: z.number().positive(),
	/** Hasta cuántos tiles de su centro (Chebyshev, en x e y) se la nombra en el sidebar. */
	radio: z.number().int().positive(),
	/**
	 * Está en el subsuelo profundo (SUH-3 de `specs/archivo/63-subsuelo-profundo.md`), en las regiones de los niveles de `profundidad`. Las de la
	 * superficie, sin estos campos.
	 */
	subsuelo: z.literal(true).optional(),
	profundidad: esquemaProfundidades.optional(),
	/** Una del subsuelo: el tipo de la superficie debajo del que siempre hay una, en el primero de sus niveles. */
	debajoDe: esquemaId.optional(),
	/** Los biomas de la zona de su centro en que aparece. Sin `biomas`, en cualquiera. */
	biomas: z.array(esquemaId).min(1, { error: 'tiene que haber al menos un bioma (sin biomas: en cualquiera)' }).optional(),
	distancia: esquemaDistancia.optional(),
	/**
	 * Hay una por cada cuadrado de tantas regiones de lado (el pueblo, LPB-4 de `specs/archivo/62-locaciones-por-nivel.md`), en lugar de salir por su peso:
	 * ver `regionDelRepartido` en `locaciones.ts`.
	 */
	cadaRegiones: z.number().int().min(2).optional(),
	/** Lo que se dice de ella en las aldeas (LPI-1 de la misma spec). Sin el campo, solo qué es y dónde está. */
	rumor: esquemaRumor.optional(),
	/** La facción de los enemigos que pone su fábrica (NVF-4 de `specs/archivo/57-niveles-del-mundo.md`). Sin el campo, no tiene enemigos. */
	faccion: esquemaId.optional(),
	/** La tabla de `botin.json` de sus contenedores (NVF-4). Sin el campo, `general`. */
	botin: esquemaId.optional(),
	/** Cómo se ve en el mapa del mundo (spec `specs/archivo/33-mapa-del-mundo.md`, MAPD-2). */
	mapa: esquemaMapaDeLaLocacion,
	/** Lo que tiene la locación normal, sin variante (VARD-0b): una variante lo reemplaza, no lo suma. */
	...camposDeContenido,
	/** Lo que puede ser en lugar de una normal (VARD-1), si su fábrica admite variantes. */
	variantes: z.array(esquemaVariante).min(1, { error: 'tiene que haber al menos una variante (sin variantes: siempre es normal)' }).optional(),
}).superRefine((locacion, contexto) => {
	const error = (campo: string, message: string): void => {
		contexto.addIssue({ code: 'custom', path: [campo], message });
	};
	if (locacion.subsuelo) {
		if (!locacion.profundidad) error('profundidad', 'una locación del subsuelo tiene que decir en qué niveles está');
		else if (locacion.profundidad.min < 2) error('profundidad', 'las del subsuelo están del nivel 2 para abajo');
		(['cadaRegiones', 'distancia', 'rumor'] as const).filter((campo) => locacion[campo] !== undefined)
			.forEach((campo) => error(campo, 'una locación del subsuelo no puede tenerlo'));
		return;
	}
	(['profundidad', 'debajoDe'] as const).filter((campo) => locacion[campo] !== undefined)
		.forEach((campo) => error(campo, 'solo una locación del subsuelo puede tenerlo'));
});

export type DatosCambio = z.infer<typeof esquemaCambio>;
export type DatosHabitantes = z.infer<typeof esquemaHabitantes>;
export type DatosVariante = z.infer<typeof esquemaVariante>;
/** Los cambios y los habitantes de una locación: los de su variante o los de su tipo. */
export type DatosContenido = { cambios?: DatosCambio[], habitantes?: DatosHabitantes };

export type DatosLocacion = z.infer<typeof esquemaLocacion>;
