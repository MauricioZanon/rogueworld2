import { ESTADOS } from '../../entidades/AI-states/estados';
import { RANURAS_DE_ARMADURA } from '../../entidades/ranuras';
import { ATRIBUTOS, STATS_DERIVADOS } from '../../entidades/stats/tipos';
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

/** Una tirada de daño: un entero entre `min` y `max`, antes de la bonificación de fuerza. */
export const esquemaTiradaDeDaño = z.strictObject({
	min: z.number().int().nonnegative(),
	max: z.number().int().nonnegative(),
}).refine((daño) => daño.min <= daño.max, { error: 'el mínimo no puede ser mayor que el máximo', path: ['min'] });

/** El ataque natural del actor (sin armas) y su armadura natural (ver `entidades/combate.ts`). */
export const esquemaCombate = z.strictObject({
	/** La tirada de daño de su ataque natural, antes de la bonificación de fuerza. Un arma equipada la reemplaza. */
	dañoDesarmado: esquemaTiradaDeDaño,
	/** Lo que la piel, el hueso o las escamas le restan a cada golpe. Sin él, 0. */
	armaduraNatural: z.number().int().nonnegative().optional(),
});

const STATS = [...ATRIBUTOS, ...STATS_DERIVADOS] as const;

/**
 * Un modificador de un stat en los datos (de un efecto, de un arma, de una armadura): la fuente y el nombre los pone
 * quien lo aplica (`efecto:<id>` y el nombre del efecto, `equipo:<idInstancia>` y el nombre del item).
 */
export const esquemaModificador = z.strictObject({
	stat: z.enum(STATS, {
		error: (problema) => `stat desconocido: ${ String(problema.input) } (se esperaba ${ STATS.join(', ') })`,
	}),
	/** Las sumas se aplican antes que los multiplicadores (ver `Stats`). */
	tipo: z.enum(['suma', 'multiplicador']),
	valor: z.number(),
}).superRefine((modificador, contexto) => {
	if (modificador.tipo === 'multiplicador' && modificador.valor < 0) {
		contexto.addIssue({ code: 'custom', path: ['valor'], message: 'un multiplicador no puede ser negativo' });
	}
});

/**
 * Lo que dispara un arma a distancia (spec `specs/archivo/ataques-a-distancia.md`): la tirada de daño (sin la bonificación de
 * fuerza), hasta cuántos tiles llega y los ids de su munición (items apilables, validados al cargar). Cada disparo gasta
 * una unidad de la primera pila que lleva de esos ids (ver `entidades/distancia.ts`).
 */
export const esquemaDisparo = z.strictObject({
	daño: esquemaTiradaDeDaño,
	alcance: z.number().int().min(2),
	municion: z.array(z.string()).min(1, { error: 'tiene que tener al menos una munición' }),
});

/** Un item que se empuña: va en la mano principal (ver `entidades/equipo.ts`). */
export const esquemaArma = z.strictObject({
	/** Reemplaza a la tirada del ataque natural mientras está equipada. */
	daño: esquemaTiradaDeDaño,
	/** La skill con que se usa (id de `skills.json`, de `aplica: ataque`): se practica al atacar y da su bonificación. */
	skill: z.string({ error: 'falta la skill con que se usa (un id de skills.json)' }),
	/** Ocupa también la mano secundaria. Sin el campo, no. */
	dosManos: z.boolean().optional(),
	/** Los que da mientras está equipada (un hacha: `-1` a `punteria`). */
	modificadores: z.array(esquemaModificador).optional(),
	/** Un arma a distancia (el arco, la honda): lo que dispara. Su `daño` es el de golpear con ella. */
	disparo: esquemaDisparo.optional(),
});

/** Un item que se arroja bien (la piedra, la daga, la lanza). Sin él, se arroja con `DAÑO_ARROJADO_POR_DEFECTO`. */
export const esquemaArrojadizo = z.strictObject({
	/** La tirada de daño al arrojarlo, antes de la bonificación de fuerza. */
	daño: esquemaTiradaDeDaño,
});

/** Un item que se lleva puesto en una ranura que no es la mano principal: una armadura, un escudo. */
export const esquemaArmadura = z.strictObject({
	ranura: z.enum(RANURAS_DE_ARMADURA, {
		error: (problema) => `ranura inválida: ${ String(problema.input) } (se esperaba ${ RANURAS_DE_ARMADURA.join(', ') }; las armas van en armaComp)`,
	}),
	/** Lo que suma a la `armadura` de quien la lleva puesta. Sin el campo, 0. */
	armadura: z.number().int().nonnegative().optional(),
	/** Los que da mientras está equipada (un escudo: `+2` a `esquiva`). */
	modificadores: z.array(esquemaModificador).optional(),
	/**
	 * La skill que se practica al recibir un ataque con ella puesta y que da su bonificación (id de `skills.json`, de
	 * `aplica: equipo`): el escudo, `escudos`. Sin el campo, ninguna.
	 */
	skill: z.string().optional(),
});

/** Cómo se nombra la acción de usar un item: `Comer`, `Beber` o `Usar` (ver `acciones/Usar.ts`). */
export const VERBOS_DE_USO = ['comer', 'beber', 'usar'] as const;

/**
 * Un item que se come, se bebe o se usa, y se gasta (una unidad por uso). Hace al menos una de tres cosas: cura en el
 * momento, aplica efectos o los quita. Los ids de los efectos se validan al cargar (`efectos.json`).
 */
export const esquemaUso = z.strictObject({
	verbo: z.enum(VERBOS_DE_USO, {
		error: (problema) => `verbo desconocido: ${ String(problema.input) } (se esperaba ${ VERBOS_DE_USO.join(', ') })`,
	}),
	/** Vida que devuelve en el momento, sin pasar de la máxima. */
	curacion: z.number().positive().optional(),
	/** Los efectos que aplica (ids de `efectos.json`). */
	efectos: z.array(z.string()).optional(),
	/** Los efectos que quita, si los tiene (el antídoto: `veneno`). */
	quitaEfectos: z.array(z.string()).optional(),
}).refine((uso) => uso.curacion !== undefined || !!uso.efectos?.length || !!uso.quitaEfectos?.length, {
	error: 'no hace nada: tiene que tener curacion, efectos o quitaEfectos',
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
	/**
	 * Los items que cada instancia empieza llevando puestos: ids de items equipables, que no pueden ocupar la misma
	 * ranura (ver `entidades/equipo.ts`).
	 */
	equipoInicial: z.array(z.string()).optional(),
});

export type DatosNombre = z.infer<typeof esquemaNombre>;
export type DatosRender = z.infer<typeof esquemaRender>;
export type DatosStatsBase = z.infer<typeof esquemaStatsBase>;
export type DatosSalud = z.infer<typeof esquemaSalud>;
export type DatosStats = z.infer<typeof esquemaStats>;
export type DatosVision = z.infer<typeof esquemaVision>;
export type DatosCombate = z.infer<typeof esquemaCombate>;
export type DatosTiradaDeDaño = z.infer<typeof esquemaTiradaDeDaño>;
export type DatosModificador = z.infer<typeof esquemaModificador>;
export type DatosArma = z.infer<typeof esquemaArma>;
export type DatosDisparo = z.infer<typeof esquemaDisparo>;
export type DatosArrojadizo = z.infer<typeof esquemaArrojadizo>;
export type DatosArmadura = z.infer<typeof esquemaArmadura>;
export type DatosUso = z.infer<typeof esquemaUso>;
export type VerboDeUso = typeof VERBOS_DE_USO[number];
export type DatosIA = z.infer<typeof esquemaIA>;
export type DatosMovimiento = z.infer<typeof esquemaMovimiento>;
export type DatosInventario = z.infer<typeof esquemaInventario>;
export type DatosItemInicial = z.infer<typeof esquemaItemInicial>;
