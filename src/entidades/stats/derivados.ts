import type Entidad from '../Entidad';
import { itemsQueEstorban } from '../estorbo';
import { Atributo, StatDerivado } from './tipos';

/** Cuánta vida máxima da cada punto de `CON`. */
export const VIDA_POR_CON = 5;
/** Cuántos kg puede cargar por cada punto de `STR`. */
export const KG_POR_STR = 3;
/** La chance de crítico, en %, con `CUN` 10. Cada punto de `CUN` suma (o resta) 1 %. */
export const CRITICO_BASE = 5;
/** El aprendizaje, en %, con `INT` 10. Cada punto de `INT` suma (o resta) `APRENDIZAJE_POR_INT` %. */
export const APRENDIZAJE_BASE = 100;
export const APRENDIZAJE_POR_INT = 5;
/** La velocidad de un actor sin `movimientoComp.velocidad`: una acción cuesta ≈ 1 segundo por `VELOCIDAD_BASE / velocidad`. */
export const VELOCIDAD_BASE = 100;
/** El ritmo de recolección, en %, sin práctica: el tiempo de los datos (con la herramienta del nivel pedido). */
export const RITMO_DE_RECOLECCION_BASE = 100;
/** El ritmo de crafteo, en %, sin práctica: el tiempo de la receta (spec `specs/archivo/21-recetas-y-crafteo.md`, RCD-4). */
export const RITMO_DE_CRAFTEO_BASE = 100;
/** La habilidad para forzar cerraduras con `DEX` 10, en %. Cada punto de `DEX` suma (o resta) `FORZAR_CERRADURAS_POR_DEX` %. */
export const FORZAR_CERRADURAS_BASE = 50;
export const FORZAR_CERRADURAS_POR_DEX = 5;
/** A cuántos tiles ve sin luz un actor sin `visionComp.enLaOscuridad`: lo de al lado. */
export const VISION_EN_LA_OSCURIDAD_POR_DEFECTO = 1;

/** El abrigo sin ropa, en °C, y lo menos que puede ser (mojado, con algo que lo baje mucho). */
export const ABRIGO_BASE = 0;
export const ABRIGO_MINIMO = -50;

/** Cuánto maná recupera por minuto de juego por cada punto de `WIS` (redondeado hacia abajo: 2 con `WIS` 10). */
export const REGENERACION_DE_MANA_POR_WIS = 0.2;
/** La chance de lanzar un hechizo con `INT` 10, antes de su dificultad, en %. Cada punto de `INT` suma (o resta) `LANZAR_HECHIZOS_POR_INT` %. */
export const LANZAR_HECHIZOS_BASE = 70;
export const LANZAR_HECHIZOS_POR_INT = 5;

/** Cuánta stamina máxima da cada punto de `CON` y de `STR` (60 con 10 y 10). */
export const STAMINA_POR_CON = 4;
export const STAMINA_POR_STR = 2;
/** La stamina que se recupera por segundo con `CON` 0, y cada cuántos puntos de `CON` se suma 1. */
export const RECUPERACION_DE_STAMINA_BASE = 1;
export const CON_POR_PUNTO_DE_RECUPERACION = 5;

/** A cuántas personas y a cuántos animales puede llevar cualquiera (SEG-8 y SEG-9 de `specs/archivo/66-seguidores.md`). */
export const CUPO_BASE = 1;

type BaseDerivada ={ valor: number, descripcion: string };

type Derivado = {
	/** El valor antes de los modificadores del stat, con los atributos efectivos (`atributo`). */
	base: (entidad: Entidad, atributo: (atributo: Atributo) => number) => BaseDerivada,
	/** El valor efectivo nunca es menor. */
	minimo: number,
};

/** Las fórmulas de los stats derivados: el único lugar que dice de dónde sale cada uno. */
export const DERIVADOS: Record<StatDerivado, Derivado> = {
	saludMaxima: {
		base: (_entidad, atributo) => {
			const con = atributo('CON');
			return { valor: VIDA_POR_CON * con, descripcion: `${ VIDA_POR_CON } × CON ${ con }` };
		},
		minimo: 1,
	},
	pesoMaximo: {
		base: (_entidad, atributo) => {
			const str = atributo('STR');
			return { valor: KG_POR_STR * str, descripcion: `${ KG_POR_STR } × STR ${ str }` };
		},
		minimo: 0,
	},
	velocidad: {
		// La de su especie (spec `specs/archivo/49-stamina-encumbrance-y-velocidad.md`, VEL-1).
		base: (entidad) => {
			const velocidad = entidad.movimientoComp?.velocidad ?? VELOCIDAD_BASE;
			return { valor: velocidad, descripcion: `base ${ velocidad }` };
		},
		minimo: 10,
	},
	rangoVision: {
		base: (entidad) => {
			const rango = entidad.visionComp?.rango ?? 0;
			return { valor: rango, descripcion: `base ${ rango }` };
		},
		minimo: 0,
	},
	// A cuántos tiles ve sin luz (spec `specs/archivo/16-luz-y-fuego.md`, LUZD-5): sin el dato, lo de al lado.
	visionEnLaOscuridad: {
		base: (entidad) => {
			const tiles = entidad.visionComp?.enLaOscuridad ?? VISION_EN_LA_OSCURIDAD_POR_DEFECTO;
			return { valor: tiles, descripcion: `base ${ tiles }` };
		},
		minimo: 0,
	},
	// Los de combate (ver `entidades/combate.ts`).
	punteria: {
		base: (_entidad, atributo) => {
			const dex = atributo('DEX');
			return { valor: dex, descripcion: `DEX ${ dex }` };
		},
		minimo: 0,
	},
	esquiva: {
		base: (_entidad, atributo) => {
			const dex = atributo('DEX');
			return { valor: dex, descripcion: `DEX ${ dex }` };
		},
		minimo: 0,
	},
	armadura: {
		base: (entidad) => {
			const natural = entidad.combateComp?.armaduraNatural ?? 0;
			return { valor: natural, descripcion: `natural ${ natural }` };
		},
		minimo: 0,
	},
	critico: {
		base: (_entidad, atributo) => {
			const cun = atributo('CUN');
			return { valor: CRITICO_BASE + cun - 10, descripcion: `${ CRITICO_BASE } + (CUN ${ cun } − 10)` };
		},
		minimo: 0,
	},
	// Multiplica la experiencia de cada práctica (ver `entidades/skills/Skills.ts`), en %.
	aprendizaje: {
		base: (_entidad, atributo) => {
			const int = atributo('INT');
			return {
				valor: APRENDIZAJE_BASE + (APRENDIZAJE_POR_INT * (int - 10)),
				descripcion: `${ APRENDIZAJE_BASE } + ${ APRENDIZAJE_POR_INT } × (INT ${ int } − 10)`,
			};
		},
		minimo: 10,
	},
	// Divide el tiempo de recolectar (ver `entidades/recoleccion.ts`), en %: la skill `gathering` lo sube.
	ritmoDeRecoleccion: {
		base: () => ({ valor: RITMO_DE_RECOLECCION_BASE, descripcion: `base ${ RITMO_DE_RECOLECCION_BASE }` }),
		minimo: 10,
	},
	// Lo que suma a la chance de que pique un pez, en % (ver `entidades/pesca.ts`): la skill `fishing` lo sube (PSC-2 de
	// `specs/archivo/67-pesca-y-botes.md`).
	pesca: {
		base: () => ({ valor: 0, descripcion: 'base 0' }),
		minimo: 0,
	},
	// La chance de forzar una cerradura con una ganzúa, antes de su dificultad (ver `acciones/Cerraduras.ts`), en %: la skill
	// `lockpicking` lo sube (spec `specs/archivo/20-cerraduras-y-barreras.md`, BARD-6).
	forzarCerraduras: {
		base: (_entidad, atributo) => {
			const dex = atributo('DEX');
			return {
				valor: FORZAR_CERRADURAS_BASE + (FORZAR_CERRADURAS_POR_DEX * (dex - 10)),
				descripcion: `${ FORZAR_CERRADURAS_BASE } + ${ FORZAR_CERRADURAS_POR_DEX } × (DEX ${ dex } − 10)`,
			};
		},
		minimo: 0,
	},
	// Divide el tiempo de craftear (ver `entidades/crafteo/crafteo.ts`), en %: cada skill de crafteo lo sube solo para sus
	// recetas (spec `specs/archivo/21-recetas-y-crafteo.md`, RCD-4).
	ritmoDeCrafteo: {
		base: () => ({ valor: RITMO_DE_CRAFTEO_BASE, descripcion: `base ${ RITMO_DE_CRAFTEO_BASE }` }),
		minimo: 10,
	},
	// La chance, en %, de despertarse en cada paso de dormir con un enemigo cerca (ver `actividades/dormir.ts`): los traits
	// del sueño la cambian (spec `specs/archivo/27-traits.md`, TRA-5).
	alerta: {
		base: (_entidad, atributo) => {
			const wis = atributo('WIS');
			return { valor: wis, descripcion: `WIS ${ wis }` };
		},
		minimo: 0,
	},
	// Cuántos °C suma a la sensación térmica (ver `entidades/temperatura/temperatura.ts`): la ropa lo sube y estar mojado lo
	// baja (spec `specs/archivo/31-clima-y-temperatura.md`, CLID-4).
	abrigo: {
		base: () => ({ valor: ABRIGO_BASE, descripcion: `base ${ ABRIGO_BASE }` }),
		minimo: ABRIGO_MINIMO,
	},
	// El maná (spec `specs/archivo/34-mana-y-hechizos.md`, MAN-1): el máximo, cuánto recupera por minuto de juego y la chance de lanzar un
	// hechizo antes de su dificultad, en %, que la escuela del hechizo sube (ver `entidades/magia/`).
	manaMaximo: {
		base: (_entidad, atributo) => {
			const int = atributo('INT');
			const wis = atributo('WIS');
			return { valor: int + wis, descripcion: `INT ${ int } + WIS ${ wis }` };
		},
		minimo: 0,
	},
	regeneracionDeMana: {
		base: (_entidad, atributo) => {
			const wis = atributo('WIS');
			return { valor: Math.floor(wis * REGENERACION_DE_MANA_POR_WIS), descripcion: `WIS ${ wis } × ${ REGENERACION_DE_MANA_POR_WIS }` };
		},
		minimo: 0,
	},
	lanzarHechizos: {
		base: (_entidad, atributo) => {
			const int = atributo('INT');
			return {
				valor: LANZAR_HECHIZOS_BASE + (LANZAR_HECHIZOS_POR_INT * (int - 10)),
				descripcion: `${ LANZAR_HECHIZOS_BASE } + ${ LANZAR_HECHIZOS_POR_INT } × (INT ${ int } − 10)`,
			};
		},
		minimo: 0,
	},
	// El sigilo (spec `specs/archivo/39-sigilo.md`, SIGD-1): cuánto le cuesta a un NPC notar al jugador, y cuánto nota un NPC (ver
	// `entidades/sigilo.ts`).
	sigilo: {
		base: (_entidad, atributo) => {
			const cun = atributo('CUN');
			return { valor: cun, descripcion: `CUN ${ cun }` };
		},
		minimo: 0,
	},
	percepcion: {
		base: (_entidad, atributo) => {
			const wis = atributo('WIS');
			return { valor: wis, descripcion: `WIS ${ wis }` };
		},
		minimo: 0,
	},
	// La stamina (spec `specs/archivo/49-stamina-encumbrance-y-velocidad.md`, STM-1; ver `entidades/stamina.ts`): la máxima y lo que se recupera
	// por segundo de juego.
	staminaMaxima: {
		base: (_entidad, atributo) => {
			const con = atributo('CON');
			const str = atributo('STR');
			return { valor: (STAMINA_POR_CON * con) + (STAMINA_POR_STR * str), descripcion: `${ STAMINA_POR_CON } × CON ${ con } + ${ STAMINA_POR_STR } × STR ${ str }` };
		},
		// 0, en quien no tiene atributos: no se cansa.
		minimo: 0,
	},
	recuperacionDeStamina: {
		base: (_entidad, atributo) => {
			const con = atributo('CON');
			return {
				valor: RECUPERACION_DE_STAMINA_BASE + Math.floor(con / CON_POR_PUNTO_DE_RECUPERACION),
				descripcion: `${ RECUPERACION_DE_STAMINA_BASE } + CON ${ con } / ${ CON_POR_PUNTO_DE_RECUPERACION }`,
			};
		},
		minimo: 1,
	},
	// Lo que estorba la armadura puesta (ESB-2; ver `entidades/estorbo.ts`).
	estorbo: {
		base: (entidad) => {
			const items = itemsQueEstorban(entidad);
			return {
				valor: items.reduce((total, item) => total + item.armaduraComp.estorbo, 0),
				descripcion: items.map((item) => `${ item.nombreComp.nombre } ${ item.armaduraComp.estorbo }`).join(' + ') || 'base 0',
			};
		},
		minimo: 0,
	},
	// Cuántos lo pueden seguir (spec `specs/archivo/66-seguidores.md`; ver `entidades/seguidores.ts`): las skills `speechcraft` y `animal_handling`
	// los suben.
	cupoDePersonas: {
		base: () => ({ valor: CUPO_BASE, descripcion: `base ${ CUPO_BASE }` }),
		minimo: 0,
	},
	cupoDeAnimales: {
		base: () => ({ valor: CUPO_BASE, descripcion: `base ${ CUPO_BASE }` }),
		minimo: 0,
	},
};
