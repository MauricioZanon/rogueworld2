import { ESTADOS } from '../../entidades/AI-states/estados';
import { IDS_CUALIDADES } from '../../entidades/cualidades';
import { RANURAS_DE_ARMADURA } from '../../entidades/ranuras';
import { RADIO_MAXIMO_DE_LUZ } from '../../mapa/fuentesDeLuz';
import { NIVEL_MAXIMO_DE_SKILL } from '../../entidades/skills/niveles';
import { ATRIBUTOS, STATS_DERIVADOS } from '../../entidades/stats/tipos';
import { FLAGS } from '../../types/types';
import { z } from './zod';

/**
 * Esquemas de los componentes tal como se escriben en los datos. Son `strictObject`: un campo desconocido (por
 * ejemplo, un error de tipeo como `colrSimbolo`) es un error. Los tipos de los datos se derivan de acá (`z.infer`);
 * el estado de partida que se agrega al crear una entidad (salud actual, FOV, camino...) se tipa aparte, en
 * `entidades/componentes/`.
 */

/** Las estaciones del año, en orden (spec `specs/archivo/31-clima-y-temperatura.md`, CAL-1). Acá y no en `biomas.ts`: las usan los componentes. */
export const ESTACIONES = ['primavera', 'verano', 'otono', 'invierno'] as const;
export type Estacion = typeof ESTACIONES[number];

/** Una lista de estaciones, sin repetir (las de un recurso que se junta, las de una planta que rebrota). */
export const esquemaEstaciones = z.array(z.enum(ESTACIONES)).min(1)
	.refine((estaciones) => new Set(estaciones).size === estaciones.length, { error: 'una estación repetida' });

export const esquemaColor = z.string().regex(/^#([0-9a-fA-F]{3,4}|[0-9a-fA-F]{6}|[0-9a-fA-F]{8})$/, {
	error: 'se esperaba un color hexadecimal (#rgb, #rgba, #rrggbb o #rrggbbaa)',
});

export const esquemaNombre = z.strictObject({
	/** Nombre visible: solo se muestra, no identifica a la entidad. */
	nombre: z.string().regex(/\S/, { error: 'no puede estar vacío' }),
	/** El nombre de más de una unidad de un item apilable (`arrows`); sin él, se usa `nombre`. Solo se muestra. */
	plural: z.string().regex(/\S/, { error: 'no puede estar vacío' }).optional(),
	/** No se cuenta: va sin artículo (`You make bread.`, no `a bread`). */
	incontable: z.literal(true).optional(),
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

/**
 * Lo que puede hacerle un golpe al que lo recibe, además del daño (spec `specs/archivo/19-heridas-y-enfermedades.md`, HERD-2): cada
 * entrada se tira una vez cuando el golpe acierta, hace daño y no mata, y aplica sus efectos (ids de `efectos.json`,
 * validados al cargar) con esa chance; un crítico las aplica todas sin tirar (ver `resolverAtaque`).
 */
export const esquemaAlGolpear = z.array(z.strictObject({
	/** En %, de 1 a 100. */
	chance: z.number().min(1).max(100),
	efectos: z.array(z.string()).min(1, { error: 'tiene que tener al menos un efecto' }),
}));

/**
 * Cómo lastima un ataque (spec `specs/archivo/50-partes-del-cuerpo.md`, PCD-4), un hechizo o un efecto (CRR-1 de
 * `specs/archivo/61-criaturas.md`): lo usan las fracturas (un golpe contundente) y las resistencias. Ver `tipoDeDañoDe` en
 * `entidades/combate.ts` y `entidades/rasgos.ts`.
 */
export const TIPOS_DE_DAÑO = ['corte', 'perforacion', 'contundente', 'fuego', 'frio', 'magia'] as const;
export type TipoDeDaño = typeof TIPOS_DE_DAÑO[number];

export const esquemaTipoDeDaño = z.enum(TIPOS_DE_DAÑO, {
	error: (problema) => `tipo de daño desconocido: ${ String(problema.input) } (se esperaba ${ TIPOS_DE_DAÑO.join(', ') })`,
});

/** Lo que lastima a un actor con `soloLoDaña`: lo de plata (el flag `PLATA`) o un tipo de daño. */
export const LO_QUE_DAÑA = ['PLATA', ...TIPOS_DE_DAÑO] as const;

/**
 * El ataque natural del actor (sin armas), su armadura natural (ver `entidades/combate.ts`) y sus rasgos (spec
 * `specs/archivo/61-criaturas.md`; ver `entidades/rasgos.ts`).
 */
export const esquemaCombate = z.strictObject({
	/** La tirada de daño de su ataque natural, antes de la bonificación de fuerza. Un arma equipada la reemplaza. */
	dañoDesarmado: esquemaTiradaDeDaño,
	/** Cómo lastima: los puños golpean, los colmillos perforan. Sin el campo, contundente. */
	tipoDeDaño: esquemaTipoDeDaño.optional(),
	/** Cómo se dice su golpe, en tercera persona (`bites`, `gores`: PCI-3 de `specs/archivo/50-partes-del-cuerpo.md`). Sin él, `hits`. */
	verbo: z.string().min(1).optional(),
	/** Lo que la piel, el hueso o las escamas le restan a cada golpe. Sin él, 0. */
	armaduraNatural: z.number().int().nonnegative().optional(),
	/** Lo que hace su ataque natural además del daño (la mordida del lobo sangra). */
	alGolpear: esquemaAlGolpear.optional(),
	/** Por cuánto se multiplica el daño que recibe de cada tipo, antes de la armadura (CRR-2): menos de 1, resiste; más, es débil. */
	resistencias: z.partialRecord(esquemaTipoDeDaño, z.number().nonnegative())
		.refine((resistencias) => Object.keys(resistencias).length > 0, { error: 'está vacío: si no resiste nada, hay que quitarlo' })
		.optional(),
	/** Un golpe que no tiene nada de esto casi no le hace daño (CRR-3): el espectro, `['PLATA', 'magia']`. */
	soloLoDaña: z.array(z.enum(LO_QUE_DAÑA)).min(1).optional(),
	/**
	 * Se cura `porTurno` de vida por turno (un segundo), salvo si hace poco recibió daño de un tipo de `salvo` o arde, y muerto de otra
	 * forma se vuelve a levantar (CRR-4). Pide `cadaver`.
	 */
	regenera: z.strictObject({ porTurno: z.number().positive(), salvo: z.array(esquemaTipoDeDaño).min(1) }).optional(),
	/** La primera vez que el jugador lo ve a `radio` tiles o menos, lo puede asustar (CRR-6): `chance`, en %, con `WIS` 10. */
	aterra: z.strictObject({ radio: z.number().int().min(1), chance: z.number().min(1).max(100) }).optional(),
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
 * Lo que dispara un arma a distancia (spec `specs/archivo/13-ataques-a-distancia.md`): la tirada de daño (sin la bonificación de
 * fuerza), hasta cuántos tiles llega y los ids de su munición (items apilables, validados al cargar). Cada disparo gasta
 * una unidad de la primera pila que lleva de esos ids (ver `entidades/distancia.ts`).
 */
export const esquemaDisparo = z.strictObject({
	daño: esquemaTiradaDeDaño,
	alcance: z.number().int().min(2),
	municion: z.array(z.string()).min(1, { error: 'tiene que tener al menos una munición' }),
	/** Lo que hace el disparo además del daño (la flecha sangra). */
	alGolpear: esquemaAlGolpear.optional(),
});

/** Un item que se empuña: va en la mano principal (ver `entidades/equipo.ts`). */
export const esquemaArma = z.strictObject({
	/** Reemplaza a la tirada del ataque natural mientras está equipada. */
	daño: esquemaTiradaDeDaño,
	/** La skill con que se usa (id de `skills.json`, de `aplica: ataque`): se practica al atacar y da su bonificación. */
	skill: z.string({ error: 'falta la skill con que se usa (un id de skills.json)' }),
	/** Cómo lastima. Sin el campo, sale de su skill (`TIPO_DE_DAÑO_POR_SKILL`). */
	tipoDeDaño: esquemaTipoDeDaño.optional(),
	/** Ocupa también la mano secundaria. Sin el campo, no. */
	dosManos: z.boolean().optional(),
	/** Los que da mientras está equipada (un hacha: `-1` a `punteria`). */
	modificadores: z.array(esquemaModificador).optional(),
	/** Un arma a distancia (el arco, la honda): lo que dispara. Su `daño` es el de golpear con ella. */
	disparo: esquemaDisparo.optional(),
	/** Los turnos que cuesta cargarla, además del de cada disparo (la ballesta, 3: ARMA-3 de `specs/archivo/60-materiales-y-equipo.md`). */
	recarga: z.number().int().positive().optional(),
	/** Su puntería suma solo la mitad de lo que da su skill, hacia abajo (la ballesta: ARMA-3). */
	mitadDeSkill: z.literal(true).optional(),
	/** Lo que hace un golpe con ella además del daño (la daga sangra). */
	alGolpear: esquemaAlGolpear.optional(),
	/**
	 * Los efectos que el actor tiene mientras la lleva puesta (ids de `efectos.json`, MAGI-2 de `specs/archivo/38-contenido-magico.md`): no
	 * vencen ni se guardan. Se validan al cargar: no perjudiciales, sin modificadores ni daño o curación periódicos.
	 */
	concede: z.array(z.string()).min(1).refine((ids) => new Set(ids).size === ids.length, { error: 'un efecto repetido' }).optional(),
}).refine((arma) => arma.recarga === undefined || arma.disparo !== undefined, {
	error: 'pide disparo: solo se carga un arma a distancia',
	path: ['recarga'],
});

/** Una munición mejor que la común (ARMA-2 de `specs/archivo/60-materiales-y-equipo.md`): la flecha de punta de acero. */
export const esquemaMunicion = z.strictObject({
	/** Lo que suma al daño del disparo del arma. */
	daño: z.number().int().positive(),
});

/** Un item que se arroja bien (la piedra, la daga, la lanza). Sin él, se arroja con `DAÑO_ARROJADO_POR_DEFECTO`. */
export const esquemaArrojadizo = z.strictObject({
	/** La tirada de daño al arrojarlo, antes de la bonificación de fuerza. */
	daño: esquemaTiradaDeDaño,
	/** Cómo lastima. Sin el campo, como el arma que es o, si no es una, contundente. */
	tipoDeDaño: esquemaTipoDeDaño.optional(),
	/** Lo que hace al pegar además del daño (la lanza arrojada sangra). */
	alGolpear: esquemaAlGolpear.optional(),
});

/** Un item que se lleva puesto en una ranura que no es la mano principal: una armadura, un escudo. */
export const esquemaArmadura = z.strictObject({
	ranura: z.enum(RANURAS_DE_ARMADURA, {
		error: (problema) => `ranura inválida: ${ String(problema.input) } (se esperaba ${ RANURAS_DE_ARMADURA.join(', ') }; las armas van en armaComp)`,
	}),
	/** Lo que le resta a cada golpe en las partes que cubre (PCA-1 de `specs/archivo/50-partes-del-cuerpo.md`). Sin el campo, 0. */
	armadura: z.number().int().nonnegative().optional(),
	/**
	 * Las partes del cuerpo que protege (ids de partes del cuerpo `humanoid`, validados al cargar; PCD-5 de la misma spec). Sin el campo, las
	 * de su ranura (`ranuras` de cada parte).
	 */
	cubre: z.array(z.string()).min(1).refine((ids) => new Set(ids).size === ids.length, { error: 'una parte repetida' }).optional(),
	/**
	 * Lo que suma al `abrigo` de quien la lleva puesta, en °C (spec `specs/archivo/31-clima-y-temperatura.md`, CLID-3): la ropa de abrigo.
	 * Sin el campo, 0.
	 */
	abrigo: z.number().optional(),
	/**
	 * Cuánto estorba a quien la lleva puesta (ESB-1 de `specs/archivo/49-stamina-encumbrance-y-velocidad.md`, `Bulk` en la interfaz): por punto, −1 a
	 * `esquiva`, −2 a `sigilo` y a `lanzarHechizos` y 5 % más de gasto de stamina. Sin el campo, 0.
	 */
	estorbo: z.number().int().min(0).max(10).optional(),
	/** Los que da mientras está equipada (un escudo: `+2` a `esquiva`). */
	modificadores: z.array(esquemaModificador).optional(),
	/**
	 * La skill que se practica al recibir un ataque con ella puesta y que da su bonificación (id de `skills.json`, de
	 * `aplica: equipo`): el escudo, `shields`. Sin el campo, ninguna.
	 */
	skill: z.string().optional(),
	/**
	 * Los efectos que el actor tiene mientras la lleva puesta (ids de `efectos.json`, MAGI-2 de `specs/archivo/38-contenido-magico.md`): no
	 * vencen ni se guardan. Se validan al cargar: no perjudiciales, sin modificadores ni daño o curación periódicos.
	 */
	concede: z.array(z.string()).min(1).refine((ids) => new Set(ids).size === ids.length, { error: 'un efecto repetido' }).optional(),
});

/** Cómo se nombra la acción de usar un item: `Comer`, `Beber` o `Usar` (ver `acciones/Usar.ts`). */
export const VERBOS_DE_USO = ['comer', 'beber', 'usar'] as const;

/**
 * Un item que se come, se bebe o se usa, y se gasta (una unidad por uso). Hace al menos una de cinco cosas: cura en
 * el momento, aplica efectos, los quita, los convierte en otros o alivia necesidades. Los ids de los efectos (`efectos.json`) y de las
 * necesidades (`necesidades.json`) se validan al cargar.
 */
export const esquemaUso = z.strictObject({
	verbo: z.enum(VERBOS_DE_USO, {
		error: (problema) => `verbo desconocido: ${ String(problema.input) } (se esperaba ${ VERBOS_DE_USO.join(', ') })`,
	}),
	/** Vida que devuelve en el momento, sin pasar de la máxima. */
	curacion: z.number().positive().optional(),
	/** Maná que devuelve en el momento, sin pasar del máximo (MAGA-2 de `specs/archivo/38-contenido-magico.md`): la poción de maná. */
	mana: z.number().positive().optional(),
	/** Los efectos que aplica (ids de `efectos.json`). */
	efectos: z.array(z.string()).optional(),
	/** Los efectos que quita, si los tiene (el antídoto: `poisoned`). Los que son de una parte, los quita de una sola. */
	quitaEfectos: z.array(z.string()).optional(),
	/** El efecto que convierte en otro, si lo tiene (PCE-4 de `specs/archivo/50-partes-del-cuerpo.md`): la férula, `fractured` en `splinted`. */
	convierte: z.strictObject({ de: z.string(), a: z.string() }).optional(),
	/** Los minutos de carencia que baja de cada necesidad, por id (el pan: `{ "hunger": 300 }`). */
	alivia: z.record(z.string(), z.number().positive()).optional(),
	/**
	 * Segundos de juego que lleva comerlo o beberlo: con el campo, se usa en una actividad (`comer` o `beber`) y se gasta
	 * al terminar; sin él, cuesta un turno (las pociones: se usan en combate).
	 */
	tiempo: z.number().positive().optional(),
	/** El item que queda al gastarlo (HRV-3 de `specs/archivo/55-agricultura-y-conservacion.md`; validado al cargar): el frasco vacío. */
	deja: z.string().optional(),
	/** La chance (de 0 a 1) de que enferme, como la `aguaSucia` de un terreno (HRV-3): el agua sin hervir. */
	aguaSucia: z.number().positive().max(1).optional(),
}).refine((uso) => (
	uso.curacion !== undefined || uso.mana !== undefined || !!uso.efectos?.length || !!uso.quitaEfectos?.length || Object.keys(uso.alivia ?? {}).length > 0 || uso.convierte !== undefined
), {
	error: 'no hace nada: tiene que tener curacion, mana, efectos, quitaEfectos, convierte o alivia',
}).refine((uso) => uso.tiempo === undefined || uso.verbo !== 'usar', {
	error: 'solo se come o se bebe despacio: tiempo pide el verbo comer o beber',
	path: ['tiempo'],
});

/**
 * Un item que se lee y enseña recetas, hechizos o una skill (spec `specs/archivo/22-aprender-recetas.md`, APD-3, `specs/archivo/35-aprender-hechizos.md`,
 * LEH-1, y `specs/archivo/60-materiales-y-equipo.md`, LIBR-1): un libro, un patrón, un grimorio o un manual. Leerlo es la actividad `leer` (ver `entidades/lectura.ts`) y no lo gasta. Los ids
 * se validan al cargar.
 */
export const esquemaLectura = z.strictObject({
	/** Las recetas que enseña (ids de `recetas.json`). */
	recetas: z.array(z.string()).min(1, { error: 'tiene que enseñar algo: al menos una receta' })
		.refine((ids) => new Set(ids).size === ids.length, { error: 'una receta repetida' })
		.optional(),
	/** Los hechizos que enseña (ids de `hechizos.json`): un grimorio. */
	hechizos: z.array(z.string()).min(1, { error: 'tiene que enseñar algo: al menos un hechizo' })
		.refine((ids) => new Set(ids).size === ids.length, { error: 'un hechizo repetido' })
		.optional(),
	/** La skill que enseña (id de `skills.json`): los `puntos` de experiencia que da cada lectura, sin pasar de la del nivel `hasta`. */
	skill: z.strictObject({
		id: z.string(),
		hasta: z.number().int().min(1).max(NIVEL_MAXIMO_DE_SKILL),
		puntos: z.number().int().positive(),
	}).optional(),
	/** Segundos de juego que lleva leerlo, con `aprendizaje` 100. */
	tiempo: z.number().positive(),
	/** Solo dibujos: se entiende sin saber leer (un patrón). Sin el campo, pide el flag `LEE`. */
	soloDibujos: z.literal(true).optional(),
}).refine((lectura) => lectura.recetas !== undefined || lectura.hechizos !== undefined || lectura.skill !== undefined, {
	error: 'no enseña nada: hace falta recetas, hechizos o skill',
});

/**
 * Un santuario (spec `specs/archivo/35-aprender-hechizos.md`, SAN-1): los hechizos que enseña a quien medita en él (ids de `hechizos.json`,
 * validados al cargar).
 */
export const esquemaSantuario = z.strictObject({
	hechizos: z.array(z.string()).min(1, { error: 'tiene que enseñar algo: al menos un hechizo' })
		.refine((ids) => new Set(ids).size === ids.length, { error: 'un hechizo repetido' }),
});

/** Un pergamino (spec `specs/archivo/34-mana-y-hechizos.md`, PERG-1): el id del hechizo que lleva escrito (validado al cargar). */
export const esquemaPergamino = z.strictObject({
	hechizo: z.string(),
});

export const esquemaVision = z.strictObject({
	rango: z.number().int().positive(),
	/**
	 * A cuántos tiles ve sin luz (spec `specs/archivo/16-luz-y-fuego.md`, LUZD-5): lo que está a esa distancia o menos se ve aunque
	 * esté a oscuras. Sin el campo, 1 (lo de al lado). Se lee con el stat `visionEnLaOscuridad`.
	 */
	enLaOscuridad: z.number().int().nonnegative().optional(),
	/** Cuánta `punteria` pierde en un tile iluminado (el troglodita, CRS-2 de `specs/archivo/61-criaturas.md`). Sin el campo, nada. */
	molestaLaLuz: z.number().int().positive().optional(),
});

/**
 * Una luz que se lleva (spec `specs/archivo/16-luz-y-fuego.md`, LUZD-1): la antorcha, el farol. Va en la mano secundaria y da luz
 * mientras está encendida y equipada, hasta que se le termina el combustible (ver `entidades/luces.ts`).
 */
export const esquemaLuzItem = z.strictObject({
	/** Hasta cuántos tiles ilumina (distancia euclídea). */
	radio: z.number().int().min(1).max(RADIO_MAXIMO_DE_LUZ),
	/** Segundos de juego que dura encendida, llena. */
	duracion: z.number().positive(),
	/** El id del item que la vuelve a llenar (el aceite del farol), que se gasta. Sin él, se consume al terminarse. */
	recarga: z.string().optional(),
	/** Encendida, sirve para encender otras luces y prender fuego (la antorcha). Sin el campo, no. */
	prendeFuego: z.boolean().optional(),
});

/** La luz de una feature (LUZD-2): la fogata, el brasero, el fuego. Siempre está encendida. */
export const esquemaLuzFeature = z.strictObject({
	radio: z.number().int().min(1).max(RADIO_MAXIMO_DE_LUZ),
});

/** Hasta cuántos tiles llega como mucho el calor de una feature (spec `specs/archivo/31-clima-y-temperatura.md`, CLID-2). */
export const RADIO_MAXIMO_DE_CALOR = 4;

/**
 * El calor de una feature (CLID-2; ver `entidades/temperatura/temperatura.ts`): cuántos °C suma a la sensación térmica de
 * quien está en su tile o al lado, y hasta cuántos tiles llega (cada vez menos).
 */
export const esquemaCalor = z.strictObject({
	grados: z.number().positive(),
	radio: z.number().int().min(1).max(RADIO_MAXIMO_DE_CALOR),
});

/** Un terreno que arde (spec `specs/archivo/16-luz-y-fuego.md`, LUZD-3; ver `entidades/fuego/Fuego.ts`). */
export const esquemaInflamable = z.strictObject({
	/** Segundos de juego que arde. */
	duracion: z.number().positive(),
	/** La chance, por segundo, de prenderse si arde un tile adyacente. */
	propagacion: z.number().min(0).max(1),
	/** El id del terreno en que queda al apagarse (el pasto, en tierra). Sin el campo, queda igual. */
	alQuemarse: z.string().optional(),
});

const esquemaCualidad = z.enum(IDS_CUALIDADES, {
	error: (problema) => `cualidad desconocida: ${ String(problema.input) } (se esperaba ${ IDS_CUALIDADES.join(', ') })`,
});

/**
 * Las cualidades de herramienta de un item (spec `specs/archivo/17-herramientas-y-recoleccion.md`, RECD-1): cada una con su nivel (el
 * hacha: `{ "TALAR": 2, "CORTAR": 1 }`). Sirve llevándolo, en el inventario o puesto (ver `entidades/herramientas.ts`).
 */
export const esquemaCualidades = z.partialRecord(esquemaCualidad, z.number().int().min(1));

/** Cuántas unidades de un item da un recurso: un número fijo o una tirada entre `min` y `max` (incluidos). */
export const esquemaCantidadRecolectada = z.union([
	z.number().int().min(1),
	z.strictObject({
		min: z.number().int().min(1),
		max: z.number().int().min(1),
	}).refine((cantidad) => cantidad.min <= cantidad.max, { error: 'el mínimo no puede ser mayor que el máximo', path: ['min'] }),
]);

/** Un item que da un recurso: su id (validado al cargar) y cuántos. Sin `cantidad`, 1. */
export const esquemaItemRecolectado = z.strictObject({
	id: z.string(),
	cantidad: esquemaCantidadRecolectada.optional(),
});

/** Lo que da una recolección: puede no salir siempre. */
const esquemaLoQueDa = esquemaItemRecolectado.extend({
	/** La chance (de 0 a 1) de que salga: la lombriz al labrar (PSC-3 de `specs/archivo/67-pesca-y-botes.md`). Sin el campo, sale siempre. */
	chance: z.number().gt(0).lt(1).optional(),
});

/**
 * Lo que se saca de un terreno o una feature (spec `specs/archivo/17-herramientas-y-recoleccion.md`, RECD-2; ver
 * `entidades/recoleccion.ts`): con qué, cuánto tarda, qué da y en qué se convierte.
 */
export const esquemaRecoleccion = z.strictObject({
	/** La acción, para el menú y la consola: `Chop down the tree` (la consola dice `You chop down the tree: …`). */
	accion: z.string().regex(/\S/, { error: 'no puede estar vacío' }),
	/** Para el panel de la actividad: `Chopping down the tree`. */
	gerundio: z.string().regex(/\S/, { error: 'no puede estar vacío' }),
	/** La cualidad que pide y su nivel mínimo. Sin el campo, se hace con las manos. */
	herramienta: z.strictObject({
		cualidad: esquemaCualidad,
		nivel: z.number().int().min(1),
	}).optional(),
	/** Segundos de juego que lleva con una herramienta del nivel pedido y sin práctica. */
	tiempo: z.number().positive(),
	/** Los items que da (ids de items; apilables si pueden salir más de uno). Puede estar vacío. */
	da: z.array(esquemaLoQueDa),
	/**
	 * El id en que se convierte: un terreno, si el recurso es de un terreno (sin el campo, su `pisoEquivalente`); una
	 * feature, si es de una feature (sin el campo, desaparece).
	 */
	queda: z.string().optional(),
	/**
	 * En qué estaciones hay algo que juntar (spec `specs/archivo/53-renovacion-del-mundo.md`, RNR-5): las bayas, las hierbas. Sin el
	 * campo, todo el año.
	 */
	estaciones: esquemaEstaciones.optional(),
	/**
	 * Solo en la superficie y sin una feature encima (arar, AGR-1 de `specs/archivo/55-agricultura-y-conservacion.md`). Sin el campo, en
	 * cualquier lado.
	 */
	superficie: z.literal(true).optional(),
	/**
	 * La feature que aparece en el tile, cuyo terreno no cambia (HIE-2 de `specs/archivo/67-pesca-y-botes.md`): el hoyo en el hielo. Solo en un
	 * terreno, sin una feature encima ni `queda`.
	 */
	pone: z.string().optional(),
}).refine(({ pone, queda }) => pone === undefined || queda === undefined, { error: 'el terreno no cambia si pone una feature: no puede tener queda', path: ['pone'] });

/** Uno o varios recursos del mismo lugar (AGR-1): el pasto se corta y se ara. El primero es el de siempre. */
export const esquemaRecolecciones = z.union([
	esquemaRecoleccion,
	z.array(esquemaRecoleccion).min(1, { error: 'tiene que tener al menos un recurso' }),
]);

/**
 * Una feature que vuelve a crecer (spec `specs/archivo/53-renovacion-del-mundo.md`, RNR-1): un arbusto cosechado. Cuenta los días desde
 * que el tile cambió a ella (`Tile.cambioEn`), solo los de sus estaciones (ver `mapa/rebrotes.ts`).
 */
export const esquemaRebrota = z.strictObject({
	/** La feature en que vuelve a crecer (validada al cargar). */
	a: z.string(),
	/** Cuántos días de crecimiento tarda. */
	dias: z.number().positive(),
	/** En qué estaciones crece. Sin el campo, todas (bajo tierra no hay estaciones). */
	estaciones: esquemaEstaciones.optional(),
});

/**
 * La etapa de un cultivo (AGR-2 de `specs/archivo/55-agricultura-y-conservacion.md`): crece como una planta que rebrota, pero un día con la
 * media bajo `helada` grados la mata.
 */
export const esquemaCrece = esquemaRebrota.extend({
	/** Bajo cuántos °C de media en el día se muere. Sin el campo, 0. */
	helada: z.number().optional(),
});

/** Una semilla (AGR-3): la feature del brote que pone al sembrarla (validada al cargar). */
export const esquemaSemilla = z.strictObject({
	cultivo: z.string(),
});

/**
 * Lo que devuelve desarmar un terreno o una feature (spec `specs/archivo/23-construccion-y-muebles.md`, COND-2; ver
 * `entidades/construccion/desarmar.ts`): con qué, cuánto tarda, qué da y en qué queda. Como `recoleccion`, sin los
 * textos: la acción es siempre `Take apart the ...`.
 */
export const esquemaDesarmar = z.strictObject({
	/** La cualidad que pide y su nivel mínimo. Sin el campo, se hace con las manos. */
	herramienta: z.strictObject({
		cualidad: esquemaCualidad,
		nivel: z.number().int().min(1),
	}).optional(),
	/** Segundos de juego que lleva con una herramienta del nivel pedido. */
	tiempo: z.number().positive(),
	/** Los items que devuelve (ids de items; apilables si pueden salir más de uno). Puede estar vacío. */
	da: z.array(esquemaItemRecolectado),
	/** El id en que queda: un terreno (sin el campo, su `pisoEquivalente`) o una feature (sin el campo, desaparece). */
	queda: z.string().optional(),
	/** Cómo se llama lo que se desarma, si no es la definición entera: `roof`, el techo de un piso (TCH-3 de `specs/archivo/56-refugio-y-base.md`). */
	nombre: z.string().regex(/\S/, { error: 'no puede estar vacío' }).optional(),
});

/** Una cama (COND-3): cuánto más rápido baja el cansancio durmiendo encima (1,5: la mitad más rápido). */
export const esquemaCama = z.strictObject({
	descanso: z.number().positive(),
	/** El id del efecto que hay que tener para dormir en ella (LPB-4 de `specs/archivo/62-locaciones-por-nivel.md`): el de haberla pagado. */
	pide: z.string().optional(),
});

/**
 * Un taller que cuenta como otro (LPA-2 y LPD-1 de `specs/archivo/62-locaciones-por-nivel.md`): la muela del molino, como un molinillo; la forja enana, como
 * una forja. `como`: el id de la feature que reemplaza en el `cerca` de una receta o de una reparación. `ritmo`: por cuánto divide el tiempo de lo
 * que se hace ahí. Sin el campo, 1.
 */
export const esquemaTaller = z.strictObject({
	como: z.string(),
	ritmo: z.number().min(1).optional(),
});

/** Una posada (LPB-4 de la misma spec): lo que cobra la noche, en monedas, y el id del efecto que le da a quien paga. */
export const esquemaPosada = z.strictObject({
	precio: z.number().int().min(1),
	efecto: z.string(),
});

/** De qué cupo ocupa un lugar quien sigue por un contrato. */
export const CLASES_DE_SEGUIDOR = ['persona', 'animal'] as const;

/**
 * Cómo sigue a alguien (SEG-1 de `specs/archivo/66-seguidores.md`; ver `entidades/seguidores.ts`): lo que cuesta al empezar y lo que cobra por día, en
 * monedas (0: nada), de qué cupo ocupa un lugar y con cuánta lealtad empieza.
 */
export const esquemaContrato = z.strictObject({
	precio: z.number().int().min(0),
	salario: z.number().int().min(0),
	clase: z.enum(CLASES_DE_SEGUIDOR),
	lealtad: z.number().int().min(1).max(100),
});

/**
 * Un animal que se amansa con comida (DOM-2 de `specs/archivo/68-domar-y-criar.md`; ver `entidades/domar.ts`): los items que le gustan y
 * cuánta confianza suma cada comida (de 100). Al amansarlo es ganado (`esquemaGanado`).
 */
export const esquemaDomable = z.strictObject({
	come: z.array(z.string()).min(1, { error: 'tiene que gustarle algo' })
		.refine((ids) => new Set(ids).size === ids.length, { error: 'un item repetido' }),
	confianza: z.number().positive().max(100),
});

/**
 * Un animal de corral (punto 2 de la misma spec; ver `mapa/corrales.ts`).
 */
export const esquemaGanado = z.strictObject({
	/** Cuántos tiles de pasto lo alimentan por día (COR-4). */
	pasto: z.number().int().min(1),
	/** Lo que come del comedero: cuántas unidades de cada item hacen una ración, la de un día (COR-5). */
	forraje: z.record(z.string(), z.number().positive()),
	/** Lo que cuesta comprarlo, en monedas: el precio final (DOM-6). */
	precio: z.number().int().min(1),
	/** La cría (GAN-3): cómo se llama, cada cuántos días nace una y el cadáver que deja mientras es `young`. */
	cria: z.strictObject({
		nombre: z.string().regex(/\S/, { error: 'no puede estar vacío' }),
		plural: z.string().regex(/\S/, { error: 'no puede estar vacío' }),
		dias: z.number().int().min(1),
		cadaver: z.string(),
	}),
});

/** Lo que da un animal de corral bien comido (GAN-1 de la misma spec; ver `entidades/ganado.ts`). */
export const esquemaProduce = z.strictObject({
	/** El item. */
	da: z.string(),
	/** Cuántas unidades da cada vez. Sin el campo, una. */
	cantidad: z.number().int().min(1).optional(),
	/** Cada cuántos días comido. */
	cada: z.number().int().min(1),
	/** En qué estaciones. Sin el campo, en todas. */
	estaciones: esquemaEstaciones.optional(),
	/** Cuántas veces guarda sin que se las saquen; lo que deja en el suelo, cuántas por animal. */
	maximo: z.number().int().min(1),
	/** La cualidad que hace falta para sacárselo, de nivel 1. */
	herramienta: z.enum(IDS_CUALIDADES).optional(),
	/** El item que se gasta por cada una (el frasco vacío). */
	usa: z.string().optional(),
	/** Cómo se lo saca: el verbo (`Milk`), lo que se está haciendo (`milking`) y los segundos que lleva. Sin el campo, lo deja en el suelo. */
	accion: z.strictObject({
		verbo: z.string().regex(/\S/, { error: 'no puede estar vacío' }),
		gerundio: z.string().regex(/\S/, { error: 'no puede estar vacío' }),
		tiempo: z.number().positive(),
	}).optional(),
}).refine(({ accion, herramienta, usa }) => !!accion || (!herramienta && !usa), {
	error: 'lo que deja en el suelo no pide nada: herramienta y usa piden accion',
});

/**
 * Un contenedor (spec `specs/archivo/24-contenedores.md`, CTD-1; ver `entidades/contenedores.ts`): los items de su tile están
 * adentro. `capacidad`: cuánto se puede guardar a propósito, en kg. `conservacion`: lo que multiplica a la velocidad con que se pudre
 * lo de adentro (PUD-3 de `specs/archivo/55-agricultura-y-conservacion.md`; ver `entidades/perecedero.ts`): la despensa, 0,5. Sin el
 * campo, 1; la nasa, 0: los peces siguen vivos. `soloSacar`: no se guarda nada en él (la nasa, NAS-2 de `specs/archivo/67-pesca-y-botes.md`).
 */
export const esquemaContenedor = z.strictObject({
	capacidad: z.number().positive(),
	conservacion: z.number().nonnegative().max(1).optional(),
	soloSacar: z.literal(true).optional(),
});

/**
 * Una puerta cerrada con llave (spec `specs/archivo/20-cerraduras-y-barreras.md`, BARD-1; ver `entidades/acciones/Cerraduras.ts`) o un
 * cofre cerrado con llave (spec `specs/archivo/24-contenedores.md`, CTD-2): qué llave la abre, cuánto cuesta forzarla y en qué queda.
 */
export const esquemaCerradura = z.strictObject({
	/**
	 * El id del item que la abre (validado al cargar). Basta con llevarlo. Sin el campo, no tiene llave: solo se fuerza
	 * (CTD-3).
	 */
	llave: z.string().optional(),
	/** Cuánto resta a la chance de forzarla, en %. */
	dificultad: z.number().min(0).max(100),
	/**
	 * En qué queda al abrirla con la llave o con una ganzúa: una puerta cerrada (con `abrir`) o, la de un cofre, un
	 * contenedor sin cerradura.
	 */
	queda: z.string(),
	/** En qué queda al forzarla con una pata de cabra, que rompe la cerradura. Sin el campo, `queda`. */
	rota: z.string().optional(),
});

/** Los lados de una tranca: de cuál se destraba la puerta. */
export const LADOS_DE_TRANCA = ['norte', 'sur', 'este', 'oeste'] as const;

/** Una puerta trabada (BARD-1; ver `entidades/acciones/puertas.ts`): de qué lado está la tranca y en qué queda. */
export const esquemaTranca = z.strictObject({
	lado: z.enum(LADOS_DE_TRANCA, {
		error: (problema) => `lado desconocido: ${ String(problema.input) } (se esperaba ${ LADOS_DE_TRANCA.join(', ') })`,
	}),
	/** El terreno en que queda al destrabarla (una puerta cerrada común). */
	queda: z.string(),
	/** El item que deja al destrabarla, en el tile de quien la destraba (la tranca, TRB-3 de `specs/archivo/56-refugio-y-base.md`). */
	devuelve: z.string().optional(),
});

/** Un terreno que se rompe a golpes (BARD-1; ver `entidades/acciones/Romper.ts`): cuánto tarda y en qué queda. */
export const esquemaRomper = z.strictObject({
	/** Segundos de juego que tarda un actor con `STR` 10 y sin herramienta. Más fuerza o algo para talar lo acortan. */
	tiempo: z.number().positive(),
	/** El terreno en que queda (la puerta rota). */
	queda: z.string(),
	/** Aguanta los golpes de los NPC (un muro de madera): solo lo rompe la actividad del jugador (MUR-3 de `specs/archivo/56-refugio-y-base.md`). */
	aguantaGolpes: z.literal(true).optional(),
});

/**
 * Un mecanismo (BARD-3; ver `entidades/acciones/Accionar.ts`): una feature que, al accionarla, cambia los terrenos de
 * `alterna` en su nivel a `radio` tiles o menos, y queda en `queda`.
 */
export const esquemaMecanismo = z.strictObject({
	/** La acción, para el menú y la consola: `Pull the lever`. */
	accion: z.string().regex(/\S/, { error: 'no puede estar vacío' }),
	/** Cada terreno `de` pasa a ser su `a` (ids de terrenos). */
	alterna: z.array(z.strictObject({ de: z.string(), a: z.string() })).min(1, { error: 'tiene que alternar al menos un terreno' }),
	/** Hasta qué distancia (Chebyshev, en tiles) cambia los terrenos. */
	radio: z.number().int().min(1),
	/** La feature en que queda (la palanca baja). */
	queda: z.string(),
});

export const esquemaIA = z.strictObject({
	/** Tiene que existir. Los otros estados, si no existen, se reemplazan por `idle` con un aviso. */
	idle: z.enum(ESTADOS as [string, ...string[]], {
		error: (problema) => `no existe el estado de IA ${ String(problema.input) }`,
	}),
	combat: z.string(),
	searching: z.string(),
	/**
	 * Con la vida en esta fracción de la máxima o menos, en combate, pasa al estado `flee` (spec `specs/archivo/14-ia-ampliada.md`).
	 * Sin el campo, nunca huye por la vida.
	 */
	huyeConVida: z.number().gt(0).lt(1).optional(),
	/** A cuántos tiles avisa a sus aliados al entrar en combate (un grito). Sin el campo, no avisa. */
	radioDeAviso: z.number().int().min(1).optional(),
	/**
	 * Asustadizo (spec `specs/archivo/18-fauna-y-caza.md`, FAUD-4): huye de quien ve a esta distancia o menos y no es su aliado,
	 * aunque no sea su enemigo. Sin el campo, solo huye de sus enemigos (y con poca vida).
	 */
	distanciaDeHuida: z.number().int().min(1).optional(),
	/**
	 * Caza en manada (spec `specs/archivo/51-ia-tactica.md`, IAM-1): espera a los de su misma definición antes de atacar y se retira con ellos.
	 * Los que la tienen conviene que tengan `radioDeAviso`, para que la manada entre en combate junta.
	 */
	manada: z.boolean().optional(),
	/** Sigue el rastro del jugador que perdió de vista (IAS-3). */
	rastrea: z.boolean().optional(),
	/** Empieza oculto, y ataca a quien le pasa al lado (IAE-1). */
	emboscada: z.boolean().optional(),
	/** Cuándo anda por la superficie (IAN-1): el resto del tiempo busca un refugio oscuro o techado. Sin el campo, siempre. */
	horario: z.enum(['noche', 'dia']).optional(),
	/** No se cansa: no gasta stamina (IAT-2). */
	incansable: z.boolean().optional(),
});

/**
 * Un mercader (spec `specs/archivo/32-aldeas-npc-y-comercio.md`, ALDD-2): `venta` multiplica el valor de lo que vende (≥ 1) y `compra` es
 * la fracción del valor que paga por lo que compra (de 0 a 1). Vende lo de su inventario y paga con sus monedas.
 */
export const esquemaComercio = z.strictObject({
	venta: z.number().min(1),
	compra: z.number().gt(0).max(1),
	/**
	 * Las monturas que vende (spec `specs/archivo/43-monturas-y-carros.md`, MOND-3): ids de actores con `montura`, a su `valor` por `venta`. Sin el campo,
	 * ninguna.
	 */
	monturas: z.array(z.string()).min(1).optional(),
	/** El ganado que vende, ya manso (DOM-6 de `specs/archivo/68-domar-y-criar.md`): ids de actores con `ganado`, a su `precio`. Sin el campo, ninguno. */
	ganado: z.array(z.string()).min(1).optional(),
});

/**
 * Una montura (spec `specs/archivo/43-monturas-y-carros.md`, MOND-2; ver `entidades/monturas.ts`): `velocidad` multiplica el costo de moverse de
 * quien la monta, `carga` es lo que le suma a su peso máximo (kg) y `valor`, lo que cuesta comprarla (monedas, antes de la `venta`).
 */
export const esquemaMontura = z.strictObject({
	velocidad: z.number().gt(0).max(1),
	carga: z.number().nonnegative(),
	valor: z.number().int().min(1),
});

/** Una skill que enseña un maestro y hasta qué nivel (ALDD-2). */
export const esquemaSkillQueEnseña = z.strictObject({
	id: z.string(),
	hasta: z.number().int().min(1).max(NIVEL_MAXIMO_DE_SKILL),
});

/** Un maestro (ALDD-2): las recetas que enseña y las skills, cada una hasta un nivel. Al menos una de las dos. */
export const esquemaMaestro = z.strictObject({
	recetas: z.array(z.string()).min(1)
		.refine((ids) => new Set(ids).size === ids.length, { error: 'una receta repetida' })
		.optional(),
	skills: z.array(esquemaSkillQueEnseña).min(1)
		.refine((skills) => new Set(skills.map(({ id }) => id)).size === skills.length, { error: 'una skill repetida' })
		.optional(),
	/** Los hechizos que enseña (spec `specs/archivo/35-aprender-hechizos.md`, MAEH-1), validados al cargar. */
	hechizos: z.array(z.string()).min(1)
		.refine((ids) => new Set(ids).size === ids.length, { error: 'un hechizo repetido' })
		.optional(),
	/** Cuánto sube la reputación del alumno con su facción por cada cosa que le enseña (LPC-3 de `specs/archivo/62-locaciones-por-nivel.md`). Sin el campo, nada. */
	reputacion: z.number().int().positive().optional(),
}).refine((maestro) => maestro.recetas !== undefined || maestro.skills !== undefined || maestro.hechizos !== undefined, {
	error: 'no enseña nada: hace falta recetas, skills o hechizos',
});

/**
 * El hechicero (LPC-3 de `specs/archivo/62-locaciones-por-nivel.md`): abre los sellos de su torre, a `radio` tiles o menos de su lugar de trabajo, a quien tiene al menos esa
 * `reputacion` con su facción.
 */
export const esquemaAbreSellos = z.strictObject({
	reputacion: z.number().int().min(-100).max(100),
	radio: z.number().int().min(1),
});

/**
 * Lo que cuida un guardián (el estado `guardian`, LPC-3 de la misma spec): los tiles a `radio` o menos de su lugar de trabajo. Ataca a quien
 * entra ahí con menos de esa `reputacion` con su facción.
 */
export const esquemaGuarda = z.strictObject({
	reputacion: z.number().int().min(-100).max(100),
	radio: z.number().int().min(1),
});

export const esquemaMovimiento = z.strictObject({
	tipoMovimiento: z.enum(['walk']),
	/**
	 * Solo pisa terrenos con alguno de estos flags (spec `specs/archivo/36-transitabilidad-por-actor.md`, TRA-3): el pez, `AGUA`. Sin el
	 * campo, cualquiera que pueda pisar.
	 */
	soloPor: z.array(z.enum(FLAGS)).min(1).optional(),
	/**
	 * La base de su stat `velocidad` (VEL-1 de `specs/archivo/49-stamina-encumbrance-y-velocidad.md`): una acción le cuesta 100 / velocidad de lo
	 * normal. Sin el campo, 100.
	 */
	velocidad: z.number().int().min(10).max(300).optional(),
	/**
	 * Vuela (CRR-5 de `specs/archivo/61-criaturas.md`): cruza el agua y los peligros del suelo sin sufrirlos, y ningún terreno lo frena. No
	 * pasa los muros.
	 */
	vuela: z.literal(true).optional(),
});

/**
 * Una condición que cumple un actor (TRA-1 de `specs/archivo/36-transitabilidad-por-actor.md`): tener un flag (de su definición, su raza o
 * sus traits) o un efecto activo (el id se valida al cargar).
 */
export const esquemaCondicion = z.union([
	z.strictObject({ flag: z.enum(FLAGS) }),
	z.strictObject({ efecto: z.string() }),
]);

/**
 * Un terreno intransitable que deja pasar a quien cumple alguna condición (TRA-2), con el motivo para el que no puede. Sin `con`, no
 * pasa nadie: una barrera que solo abre la magia, y el motivo dice qué es (BMS-1 de `specs/archivo/37-barreras-magicas.md`).
 */
export const esquemaPaso = z.strictObject({
	con: z.array(esquemaCondicion).min(1).optional(),
	/** Para el jugador que no puede pasar: `You can't swim.` */
	motivo: z.string().min(1),
});

/** El peligro de un terreno (PELT-1): el efecto que le aplica a quien entra o termina su turno ahí, salvo que cumpla `salvo`. */
export const esquemaPeligro = z.strictObject({
	efecto: z.string(),
	salvo: z.array(esquemaCondicion).min(1).optional(),
	/** Para el jugador: `You'll get soaked.` */
	aviso: z.string().min(1),
});

/**
 * El peligro de una feature (TRP-3 de `specs/archivo/56-refugio-y-base.md`; ver `entidades/trampas.ts`): el pozo con estacas. A diferencia del de un
 * terreno, lo sufre una sola vez quien entra: el `daño`, en una pierna, y el `efecto` en ella.
 */
export const esquemaPeligroDeFeature = z.strictObject({
	efecto: z.string(),
	daño: esquemaTiradaDeDaño,
	/** Para el jugador: `The pit is full of sharpened stakes.` */
	aviso: z.string().min(1),
});

/**
 * Un lazo (TRP-1 de `specs/archivo/56-refugio-y-base.md`; ver `mapa/trampas.ts`): cada `horas`, si en su chunk hay animales vivos de la especie
 * `presa`, atrapa uno con esa `chance` y queda en `queda`.
 */
export const esquemaLazo = z.strictObject({
	presa: z.string(),
	horas: z.number().positive(),
	chance: z.number().positive().max(1),
	/** La feature del lazo disparado. */
	queda: z.string(),
});

/**
 * Una nasa (NAS-1 de `specs/archivo/67-pesca-y-botes.md`; ver `mapa/pesca/nasas.ts`): cada `horas`, si en su chunk quedan peces, saca uno con esa
 * `chance`, hasta tener `maximo` adentro. Pide `contenedor`.
 */
export const esquemaNasa = z.strictObject({
	horas: z.number().positive(),
	chance: z.number().positive().max(1),
	maximo: z.number().int().positive(),
});

/** Un bote (BOT-1 de la misma spec; ver `entidades/botes.ts`): cuánto cuesta cada paso y cuántos lleva además de quien rema. Pide `contenedor`. */
export const esquemaBote = z.strictObject({
	costo: z.number().min(1),
	pasajeros: z.number().int().min(0).max(1),
});

/** La carnada (PSC-3 de la misma spec; ver `entidades/pesca.ts`): cuánto suma a la chance, en %, y para qué pez (sin el campo, todos). */
export const esquemaCebo = z.strictObject({
	suma: z.number().positive(),
	para: z.string().optional(),
});

/** Los peligros de un terreno: uno o una lista (el agua profunda moja a todos y ahoga a quien no nada; AGU-3 de `specs/archivo/47-variantes-de-locaciones.md`). */
export const esquemaPeligros = z.union([esquemaPeligro, z.array(esquemaPeligro).min(1)]);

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
export type DatosLuzItem = z.infer<typeof esquemaLuzItem>;
export type DatosLuzFeature = z.infer<typeof esquemaLuzFeature>;
export type DatosInflamable = z.infer<typeof esquemaInflamable>;
export type DatosCalor = z.infer<typeof esquemaCalor>;
export type DatosAlGolpear = z.infer<typeof esquemaAlGolpear>;
export type DatosCombate = z.infer<typeof esquemaCombate>;
export type DatosTiradaDeDaño = z.infer<typeof esquemaTiradaDeDaño>;
export type DatosModificador = z.infer<typeof esquemaModificador>;
export type DatosArma = z.infer<typeof esquemaArma>;
export type DatosDisparo = z.infer<typeof esquemaDisparo>;
export type DatosArrojadizo = z.infer<typeof esquemaArrojadizo>;
export type DatosMunicion = z.infer<typeof esquemaMunicion>;
export type DatosArmadura = z.infer<typeof esquemaArmadura>;
export type DatosUso = z.infer<typeof esquemaUso>;
export type DatosLectura = z.infer<typeof esquemaLectura>;
export type DatosPergamino = z.infer<typeof esquemaPergamino>;
export type DatosSantuario = z.infer<typeof esquemaSantuario>;
export type VerboDeUso = typeof VERBOS_DE_USO[number];
export type DatosCualidades = z.infer<typeof esquemaCualidades>;
export type DatosRecoleccion = z.infer<typeof esquemaRecoleccion>;
export type DatosRebrota = z.infer<typeof esquemaRebrota>;
export type DatosCrece = z.infer<typeof esquemaCrece>;
export type DatosSemilla = z.infer<typeof esquemaSemilla>;
export type DatosDesarmar = z.infer<typeof esquemaDesarmar>;
export type DatosCama = z.infer<typeof esquemaCama>;
export type DatosTaller = z.infer<typeof esquemaTaller>;
export type DatosPosada = z.infer<typeof esquemaPosada>;
export type DatosContrato = z.infer<typeof esquemaContrato>;
export type ClaseDeSeguidor = typeof CLASES_DE_SEGUIDOR[number];
export type DatosDomable = z.infer<typeof esquemaDomable>;
export type DatosGanado = z.infer<typeof esquemaGanado>;
export type DatosProduce = z.infer<typeof esquemaProduce>;
export type DatosAbreSellos = z.infer<typeof esquemaAbreSellos>;
export type DatosGuarda = z.infer<typeof esquemaGuarda>;
export type DatosContenedor = z.infer<typeof esquemaContenedor>;
export type DatosItemRecolectado = z.infer<typeof esquemaLoQueDa>;
export type DatosCerradura = z.infer<typeof esquemaCerradura>;
export type DatosTranca = z.infer<typeof esquemaTranca>;
export type LadoDeTranca = typeof LADOS_DE_TRANCA[number];
export type DatosRomper = z.infer<typeof esquemaRomper>;
export type DatosMecanismo = z.infer<typeof esquemaMecanismo>;
export type DatosIA = z.infer<typeof esquemaIA>;
export type DatosComercio = z.infer<typeof esquemaComercio>;
export type DatosMontura = z.infer<typeof esquemaMontura>;
export type DatosMaestro = z.infer<typeof esquemaMaestro>;
export type DatosMovimiento = z.infer<typeof esquemaMovimiento>;
export type DatosCondicion = z.infer<typeof esquemaCondicion>;
export type DatosPaso = z.infer<typeof esquemaPaso>;
export type DatosPeligro = z.infer<typeof esquemaPeligro>;
export type DatosPeligroDeFeature = z.infer<typeof esquemaPeligroDeFeature>;
export type DatosLazo = z.infer<typeof esquemaLazo>;
export type DatosNasa = z.infer<typeof esquemaNasa>;
export type DatosBote = z.infer<typeof esquemaBote>;
export type DatosCebo = z.infer<typeof esquemaCebo>;
export type DatosInventario = z.infer<typeof esquemaInventario>;
export type DatosItemInicial = z.infer<typeof esquemaItemInicial>;
