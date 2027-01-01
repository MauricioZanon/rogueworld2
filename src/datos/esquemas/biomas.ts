import { esquemaCantidadRecolectada, esquemaColor, esquemaEstaciones, esquemaItemRecolectado } from './componentes';
import { esquemaId } from './definiciones';
import { esquemaNiveles } from './niveles';
import { z } from './zod';

const textoNoVacio = z.string().regex(/\S/, { error: 'no puede estar vacío' });

/** Un valor del clima o del ruido, en percentiles: de 0 a 1. */
const esquemaFraccion = z.number().min(0).max(1);

/** Los valores de un campo del clima que acepta un bioma: `min` incluido, `max` excluido; sin uno de los dos, sin límite de ese lado. */
const esquemaRango = z.strictObject({
	min: esquemaFraccion.optional(),
	max: esquemaFraccion.optional(),
}).refine(({ min, max }) => min === undefined || max === undefined || min < max, { error: 'el mínimo tiene que ser menor que el máximo', path: ['min'] });

/** Los campos del clima (spec `specs/archivo/29-biomas.md`, BIOC-2). */
export const CAMPOS_DEL_CLIMA = ['altitud', 'temperatura', 'humedad'] as const;
export type CampoDelClima = typeof CAMPOS_DEL_CLIMA[number];

/** Los campos del clima del subsuelo (spec `specs/archivo/63-subsuelo-profundo.md`, SUB-1): sin altitud. */
export const CAMPOS_DEL_CLIMA_DEL_SUBSUELO = ['humedad', 'calor'] as const;
export type CampoDelClimaDelSubsuelo = typeof CAMPOS_DEL_CLIMA_DEL_SUBSUELO[number];

/** Uno de la superficie usa `CAMPOS_DEL_CLIMA`; uno del subsuelo, `CAMPOS_DEL_CLIMA_DEL_SUBSUELO`. */
const esquemaClima = z.strictObject({
	altitud: esquemaRango.optional(),
	temperatura: esquemaRango.optional(),
	humedad: esquemaRango.optional(),
	calor: esquemaRango.optional(),
});

/** Hasta cuántos tiles puede pedir `cercaDe`: cuanto más lejos, más lugares hay que revisar para cada tile. */
export const DISTANCIA_MAXIMA_CERCA = 50;

/**
 * Solo a `distancia` tiles o menos de un lugar de otro bioma (la costa: de un lago). Ese bioma tiene que estar antes en
 * la prioridad y no tener `cercaDe`.
 */
const esquemaCercaDe = z.strictObject({
	bioma: esquemaId,
	distancia: z.number().int().positive().max(DISTANCIA_MAXIMA_CERCA),
});

/** Hasta qué nivel del subsuelo se baja (spec `specs/archivo/63-subsuelo-profundo.md`). */
export const PROFUNDIDAD_MAXIMA = 5;

/** Un nivel del subsuelo: el 1 es el de las cuevas y los dungeons. */
export const esquemaProfundidad = z.number().int().min(1).max(PROFUNDIDAD_MAXIMA);

/** Entre qué niveles del subsuelo está algo, los dos incluidos (SUB-1 y SUH-3). */
export const esquemaProfundidades = z.strictObject({ min: esquemaProfundidad, max: esquemaProfundidad })
	.refine(({ min, max }) => min <= max, { error: 'el mínimo no puede ser mayor que el máximo', path: ['min'] });

/** Una franja del ruido de detalle: el terreno de los tiles cuyo ruido (en percentiles) es menor que `hasta`. */
const esquemaCapa = z.strictObject({
	hasta: z.number().gt(0).lt(1).optional(),
	id: esquemaId,
});

const esquemaTerrenoDelBioma = z.strictObject({
	/** Multiplica la frecuencia del ruido de detalle: más de 1, manchas más chicas. Por defecto, 1. */
	escala: z.number().positive().optional(),
	/** En orden: los `hasta` crecen y el último no tiene (es el resto). */
	capas: z.array(esquemaCapa).min(1, { error: 'tiene que haber al menos una capa' }),
}).superRefine(({ capas }, contexto) => {
	capas.forEach((capa, i) => {
		const ultima = i === capas.length - 1;
		if (ultima && capa.hasta !== undefined) {
			contexto.addIssue({ code: 'custom', path: ['capas', i, 'hasta'], message: 'la última capa no lleva hasta: es el resto' });
		}
		if (!ultima && capa.hasta === undefined) {
			contexto.addIssue({ code: 'custom', path: ['capas', i, 'hasta'], message: 'solo la última capa puede no tener hasta' });
		}
		const anterior = capas[i - 1]?.hasta;
		if (capa.hasta !== undefined && anterior !== undefined && capa.hasta <= anterior) {
			contexto.addIssue({ code: 'custom', path: ['capas', i, 'hasta'], message: `tiene que ser mayor que el de la capa anterior (${ anterior })` });
		}
	});
});

/** Un recurso de un terreno: la fracción de sus tiles que lo tienen y lo que es (un terreno que lo reemplaza, una feature o items en el suelo). */
const esquemaRecursoDelBioma = z.strictObject({
	chance: z.number().gt(0).max(1),
	/** En un bioma del subsuelo, desde qué profundidad está (SUV-1 de `specs/archivo/63-subsuelo-profundo.md`). Sin el campo, en todas las suyas. */
	desde: esquemaProfundidad.optional(),
	terreno: esquemaId.optional(),
	feature: esquemaId.optional(),
	item: esquemaItemRecolectado.optional(),
}).refine(({ terreno, feature, item }) => [terreno, feature, item].filter((recurso) => recurso !== undefined).length === 1, { error: 'tiene que tener un terreno, una feature o un item, uno solo' });

const esquemaRecursosDelBioma = z.record(esquemaId, z.array(esquemaRecursoDelBioma).min(1)).superRefine((recursos, contexto) => {
	Object.entries(recursos).forEach(([terreno, lista]) => {
		const total = lista.reduce((suma, { chance }) => suma + chance, 0);
		// Con un margen por los decimales.
		if (total > 1 + 1e-9) {
			contexto.addIssue({ code: 'custom', path: [terreno], message: `las chances suman ${ total }: no pueden pasar de 1` });
		}
	});
});

/** Una especie que puede formar un grupo: su peso entre las demás del bioma y cuántos van juntos. */
const esquemaEspecie = z.strictObject({
	id: esquemaId,
	peso: z.number().positive(),
	cantidad: esquemaCantidadRecolectada,
	/** En qué niveles del mundo aparece (NVA-1 de `specs/archivo/57-niveles-del-mundo.md`). Sin el campo, en todos. */
	niveles: esquemaNiveles.optional(),
	/** A cuántos chunks del inicio (Chebyshev), como mínimo. Sin el campo, desde el inicio. */
	distanciaMinima: z.number().int().min(0).optional(),
});

/** Un pez del agua del bioma (PEZ-1 de `specs/archivo/67-pesca-y-botes.md`): un item, con su peso entre los que pican. */
const esquemaPez = z.strictObject({
	id: esquemaId,
	peso: z.number().positive(),
	/** En qué estaciones pica. Sin el campo, en todas; bajo tierra no hay. */
	estaciones: esquemaEstaciones.optional(),
	/** Solo de día o solo de noche. Sin el campo, siempre. */
	horas: z.enum(['dia', 'noche']).optional(),
	/** Solo en agua profunda. */
	soloProfunda: z.literal(true).optional(),
});

/** La pesca del bioma: cuántos peces tiene un chunk todo de agua suya (uno con menos agua, en proporción) y cuáles. */
const esquemaPesca = z.strictObject({
	poblacion: z.strictObject({ min: z.number().int().min(1), max: z.number().int().min(1) })
		.refine(({ min, max }) => min <= max, { error: 'el mínimo no puede ser mayor que el máximo', path: ['min'] }),
	especies: z.array(esquemaPez).min(1),
});

/** Cómo se ve un bioma en el mapa del mundo (spec `specs/archivo/33-mapa-del-mundo.md`, MAPD-1): un solo carácter y su color. */
const esquemaMapaDelBioma = z.strictObject({
	simbolo: z.string().refine((simbolo) => [...simbolo].length === 1, { error: 'tiene que ser un solo carácter' }),
	color: esquemaColor,
});

export { ESTACIONES } from './componentes';
export type { Estacion } from './componentes';

/**
 * El tiempo de un bioma (spec `specs/archivo/31-clima-y-temperatura.md`, CLID-1): la temperatura del aire en cada estación (en °C, la de su
 * mitad, a la hora media del día) o, en el subsuelo, donde no hay estaciones, un número (SUB-1 de
 * `specs/archivo/63-subsuelo-profundo.md`). La lluvia y la niebla no son del bioma: el cielo es uno solo (`meteorologia.ts`).
 */
const esquemaTiempoDelBioma = z.strictObject({
	temperatura: z.union([z.strictObject({
		primavera: z.number(),
		verano: z.number(),
		otono: z.number(),
		invierno: z.number(),
	}), z.number()]),
	/**
	 * En qué estaciones se hiela su agua, sin mirar la temperatura (HIE-1 de `specs/archivo/67-pesca-y-botes.md`; ver `mapa/invierno.ts`): el lago,
	 * todo el invierno. En las demás, y sin el campo, decide `UMBRAL_DE_HIELO`.
	 */
	seHiela: esquemaEstaciones.optional(),
});

/**
 * Un bioma de `biomas.json` (spec `specs/archivo/29-biomas.md`, BIOD-1). No es una definición de entidad: no tiene `tipo` ni hereda. El
 * orden del archivo es la prioridad: el bioma de un clima es el primero que lo acepta, y el último acepta todo.
 */
export const esquemaBioma = z.strictObject({
	id: esquemaId,
	/** Lo que se muestra (`deep forest`), en minúscula: la interfaz la pone en mayúscula al principio de una línea. */
	nombre: textoNoVacio,
	/** Qué es, en una frase para el jugador. */
	descripcion: textoNoVacio,
	/**
	 * Es de bajo tierra (SUB-1 de `specs/archivo/63-subsuelo-profundo.md`): los del subsuelo son una lista aparte, con su propia prioridad. Lleva
	 * `profundidad`.
	 */
	subsuelo: z.literal(true).optional(),
	/** En qué niveles del subsuelo aparece. */
	profundidad: esquemaProfundidades.optional(),
	/** Los valores de cada campo que acepta, en percentiles. Sin `clima`, acepta todo: en la superficie, solo el último. */
	clima: esquemaClima.optional(),
	/** Además del clima, solo cerca de otro bioma (la costa, junto a un lago). */
	cercaDe: esquemaCercaDe.optional(),
	terreno: esquemaTerrenoDelBioma,
	/** Por id de terreno (uno de las capas): sus recursos, en orden. */
	recursos: esquemaRecursosDelBioma.optional(),
	/** Sin `fauna`, el bioma no tiene animales. */
	fauna: z.strictObject({
		/** La chance de que un chunk del bioma tenga un grupo. */
		chance: z.number().gt(0).max(1),
		especies: z.array(esquemaEspecie).min(1),
	}).optional(),
	/** Los peces de su agua (PEZ-1 de `specs/archivo/67-pesca-y-botes.md`). Sin el campo, no hay. */
	pesca: esquemaPesca.optional(),
	/**
	 * Los grupos de enemigos de `encuentros.json` que andan por él (SUH-2 de `specs/archivo/63-subsuelo-profundo.md`): la chance de que un chunk
	 * tenga uno y sus facciones, con la misma chance cada una. Solo en el subsuelo.
	 */
	encuentros: z.strictObject({
		chance: z.number().gt(0).max(1),
		facciones: z.array(esquemaId).min(1),
	}).optional(),
	/** Su temperatura (spec `specs/archivo/31-clima-y-temperatura.md`, CLID-1). Sin el campo, `TEMPERATURA_BAJO_TIERRA`: solo en el subsuelo. */
	tiempo: esquemaTiempoDelBioma.optional(),
	/** Cómo se ve en el mapa del mundo (spec `specs/archivo/33-mapa-del-mundo.md`, MAPD-1). */
	mapa: esquemaMapaDelBioma,
}).superRefine((bioma, contexto) => {
	const error = (path: PropertyKey[], message: string): void => {
		contexto.addIssue({ code: 'custom', path, message });
	};
	const campos: readonly string[] = bioma.subsuelo ? CAMPOS_DEL_CLIMA_DEL_SUBSUELO : CAMPOS_DEL_CLIMA;
	Object.keys(bioma.clima ?? {}).filter((campo) => !campos.includes(campo)).forEach((campo) => {
		error(['clima', campo], `no es un campo del clima ${ bioma.subsuelo ? 'del subsuelo' : 'de la superficie' } (son ${ campos.join(', ') })`);
	});
	const temperatura = bioma.tiempo?.temperatura;
	if (bioma.subsuelo) {
		if (!bioma.profundidad) error(['profundidad'], 'un bioma del subsuelo tiene que decir en qué niveles aparece');
		if (bioma.cercaDe) error(['cercaDe'], 'un bioma del subsuelo no puede tener cercaDe');
		if (bioma.tiempo?.seHiela) error(['tiempo', 'seHiela'], 'bajo tierra no hay estaciones');
		bioma.pesca?.especies.forEach(({ estaciones, horas }, i) => {
			if (estaciones) error(['pesca', 'especies', i, 'estaciones'], 'bajo tierra no hay estaciones');
			if (horas) error(['pesca', 'especies', i, 'horas'], 'bajo tierra no hay día ni noche');
		});
		Object.entries(bioma.recursos ?? {}).forEach(([terreno, recursos]) => recursos.forEach(({ item }, i) => {
			if (item) error(['recursos', terreno, i, 'item'], 'un bioma del subsuelo no pone items en el suelo');
		}));
		if (temperatura !== undefined && typeof temperatura !== 'number') error(['tiempo', 'temperatura'], 'bajo tierra no hay estaciones: tiene que ser un número');
		return;
	}
	if (bioma.profundidad) error(['profundidad'], 'solo un bioma del subsuelo tiene profundidad');
	if (bioma.encuentros) error(['encuentros'], 'solo un bioma del subsuelo tiene encuentros');
	if (temperatura === undefined) error(['tiempo'], 'falta: solo un bioma del subsuelo puede no decir su temperatura');
	if (typeof temperatura === 'number') error(['tiempo', 'temperatura'], 'en la superficie tiene que decir la de cada estación');
	Object.entries(bioma.recursos ?? {}).forEach(([terreno, recursos]) => recursos.forEach(({ desde }, i) => {
		if (desde !== undefined) error(['recursos', terreno, i, 'desde'], 'solo en un bioma del subsuelo');
	}));
});

export type DatosBioma = z.infer<typeof esquemaBioma>;
export type TiempoDelBioma = z.infer<typeof esquemaTiempoDelBioma>;
export type ClimaDelBioma = NonNullable<DatosBioma['clima']>;
export type CercaDelBioma = NonNullable<DatosBioma['cercaDe']>;
export type EspecieDelBioma = z.infer<typeof esquemaEspecie>;
export type PezDelBioma = z.infer<typeof esquemaPez>;
