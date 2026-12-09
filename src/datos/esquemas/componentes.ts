import { ESTADOS } from '../../entidades/AI-states/estados';
import { z } from './zod';

/**
 * Esquemas de los componentes tal como se escriben en los datos. Son `strictObject`: un campo desconocido (por
 * ejemplo, un error de tipeo como `colrSimbolo`) es un error. Los tipos de los datos se derivan de acá (`z.infer`);
 * el estado de partida que se agrega al crear una entidad (salud actual, FOV, camino...) se tipa aparte, en
 * `entidades/componentes/`.
 */

export const esquemaColor = z.string().regex(/^#([0-9a-fA-F]{3,4}|[0-9a-fA-F]{6}|[0-9a-fA-F]{8})$/, {
	error: 'se esperaba un color hexadecimal (#rgb, #rgba, #rrggbb o #rrggbbaa)',
});

export const esquemaNombre = z.strictObject({
	/** Nombre visible: solo se muestra, no identifica a la entidad. */
	nombre: z.string().regex(/\S/, { error: 'no puede estar vacío' }),
	/** El nombre de más de una unidad de un item apilable (`arrows`); sin él, se usa `nombre`. Solo se muestra. */
	plural: z.string().regex(/\S/, { error: 'no puede estar vacío' }).optional(),
});

export const esquemaRender = z.strictObject({
	simbolo: z.string().min(1),
	colorSimbolo: esquemaColor,
	/** Varía levemente en cada tile (o en cada instancia de actor) hacia `colorSimbolo`. */
	colorFondo: esquemaColor.optional(),
});

export const esquemaStatsBase = z.strictObject({
	STR: z.number(),
	DEX: z.number(),
	INT: z.number(),
	CUN: z.number(),
	WIS: z.number(),
	CON: z.number(),
});

export const esquemaSalud = z.strictObject({
	/** La salud máxima no va en los datos: es un stat derivado (`saludMaxima`, de `CON`). */
	max: z.never({ error: 'no va en los datos: la salud máxima se deriva de CON (ver entidades/stats/derivados.ts)' }).optional(),
	/** Puntos de salud por minuto de juego (ver `entidades/regeneracion.ts`). */
	regeneracion: z.number().nonnegative(),
	/** La salud actual es estado de la partida: la inicializa `crearEntidad` con `max`. */
	actual: z.never({ error: 'es estado de la partida, no va en los datos: la salud inicial es la máxima' }).optional(),
});

export const esquemaStats = z.strictObject({
	base: esquemaStatsBase.optional(),
	salud: esquemaSalud.optional(),
}).refine((stats) => Object.keys(stats).length > 0, {
	error: 'está vacío: si la entidad no tiene el componente, hay que quitarlo',
});

/** El ataque natural del actor (sin armas) y su armadura natural (ver `entidades/combate.ts`). */
export const esquemaCombate = z.strictObject({
	/** La tirada de daño de su ataque natural, antes de la bonificación de fuerza. */
	dañoDesarmado: z.strictObject({
		min: z.number().int().nonnegative(),
		max: z.number().int().nonnegative(),
	}).refine((daño) => daño.min <= daño.max, { error: 'el mínimo no puede ser mayor que el máximo', path: ['min'] }),
	/** Lo que la piel, el hueso o las escamas le restan a cada golpe. Sin él, 0. */
	armaduraNatural: z.number().int().nonnegative().optional(),
});

export const esquemaVision = z.strictObject({
	rango: z.number().int().positive(),
});

export const esquemaIA = z.strictObject({
	/** Tiene que existir. Los otros estados, si no existen, se reemplazan por `idle` con un aviso. */
	idle: z.enum(ESTADOS as [string, ...string[]], {
		error: (problema) => `no existe el estado de IA ${ String(problema.input) }`,
	}),
	combat: z.string(),
	searching: z.string(),
});

export const esquemaMovimiento = z.strictObject({
	tipoMovimiento: z.enum(['walk']),
});

/** Una pila del inventario inicial: el id del item y cuántas unidades. */
export const esquemaItemInicial = z.strictObject({
	id: z.string(),
	cantidad: z.number().int().positive(),
});

export const esquemaInventario = z.strictObject({
	/** El peso máximo no va en los datos: es un stat derivado (`pesoMaximo`, de `STR`). */
	pesoMaximo: z.never({ error: 'no va en los datos: el peso máximo se deriva de STR (ver entidades/stats/derivados.ts)' }).optional(),
	/**
	 * Los items con los que se crea cada instancia: un id o `{ id, cantidad }` (tienen que ser items existentes y, con
	 * una cantidad mayor que 1, apilables).
	 */
	inicial: z.array(z.union([z.string(), esquemaItemInicial])).optional(),
});

export type DatosNombre = z.infer<typeof esquemaNombre>;
export type DatosRender = z.infer<typeof esquemaRender>;
export type DatosStatsBase = z.infer<typeof esquemaStatsBase>;
export type DatosSalud = z.infer<typeof esquemaSalud>;
export type DatosStats = z.infer<typeof esquemaStats>;
export type DatosVision = z.infer<typeof esquemaVision>;
export type DatosCombate = z.infer<typeof esquemaCombate>;
export type DatosIA = z.infer<typeof esquemaIA>;
export type DatosMovimiento = z.infer<typeof esquemaMovimiento>;
export type DatosInventario = z.infer<typeof esquemaInventario>;
export type DatosItemInicial = z.infer<typeof esquemaItemInicial>;
