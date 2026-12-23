import { esquemaCantidadRecolectada, esquemaColor, esquemaItemRecolectado } from './componentes';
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

const esquemaClima = z.strictObject({
	altitud: esquemaRango.optional(),
	temperatura: esquemaRango.optional(),
	humedad: esquemaRango.optional(),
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

/** Cómo se ve un bioma en el mapa del mundo (spec `specs/archivo/33-mapa-del-mundo.md`, MAPD-1): un solo carácter y su color. */
const esquemaMapaDelBioma = z.strictObject({
	simbolo: z.string().refine((simbolo) => [...simbolo].length === 1, { error: 'tiene que ser un solo carácter' }),
	color: esquemaColor,
});

export { ESTACIONES } from './componentes';
export type { Estacion } from './componentes';

/**
 * El tiempo de un bioma (spec `specs/archivo/31-clima-y-temperatura.md`, CLID-1): la temperatura del aire en cada estación (en °C, la de su
 * mitad, a la hora media del día). La lluvia y la niebla no son del bioma: el cielo es uno solo (`meteorologia.ts`).
 */
const esquemaTiempoDelBioma = z.strictObject({
	temperatura: z.strictObject({
		primavera: z.number(),
		verano: z.number(),
		otono: z.number(),
		invierno: z.number(),
	}),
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
	/** Los valores de cada campo que acepta, en percentiles. Sin `clima`, acepta todo: solo el último. */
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
	/** Su temperatura por estación (spec `specs/archivo/31-clima-y-temperatura.md`, CLID-1). */
	tiempo: esquemaTiempoDelBioma,
	/** Cómo se ve en el mapa del mundo (spec `specs/archivo/33-mapa-del-mundo.md`, MAPD-1). */
	mapa: esquemaMapaDelBioma,
});

export type DatosBioma = z.infer<typeof esquemaBioma>;
export type TiempoDelBioma = z.infer<typeof esquemaTiempoDelBioma>;
export type ClimaDelBioma = NonNullable<DatosBioma['clima']>;
export type CercaDelBioma = NonNullable<DatosBioma['cercaDe']>;
export type EspecieDelBioma = z.infer<typeof esquemaEspecie>;
