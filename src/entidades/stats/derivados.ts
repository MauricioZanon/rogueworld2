import type Entidad from '../Entidad';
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
/** La velocidad de todos los actores: una acción cuesta ≈ 1 segundo por `VELOCIDAD_BASE / velocidad`. */
export const VELOCIDAD_BASE = 100;
/** El ritmo de recolección, en %, sin práctica: el tiempo de los datos (con la herramienta del nivel pedido). */
export const RITMO_DE_RECOLECCION_BASE = 100;
/** El ritmo de crafteo, en %, sin práctica: el tiempo de la receta (spec `specs/archivo/recetas-y-crafteo.md`, RCD-4). */
export const RITMO_DE_CRAFTEO_BASE = 100;
/** La habilidad para forzar cerraduras con `DEX` 10, en %. Cada punto de `DEX` suma (o resta) `FORZAR_CERRADURAS_POR_DEX` %. */
export const FORZAR_CERRADURAS_BASE = 50;
export const FORZAR_CERRADURAS_POR_DEX = 5;
/** A cuántos tiles ve sin luz un actor sin `visionComp.enLaOscuridad`: lo de al lado. */
export const VISION_EN_LA_OSCURIDAD_POR_DEFECTO = 1;

type BaseDerivada = { valor: number, descripcion: string };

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
		base: () => ({ valor: VELOCIDAD_BASE, descripcion: `base ${ VELOCIDAD_BASE }` }),
		minimo: 10,
	},
	rangoVision: {
		base: (entidad) => {
			const rango = entidad.visionComp?.rango ?? 0;
			return { valor: rango, descripcion: `base ${ rango }` };
		},
		minimo: 0,
	},
	// A cuántos tiles ve sin luz (spec `specs/archivo/luz-y-fuego.md`, LUZD-5): sin el dato, lo de al lado.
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
	// Divide el tiempo de recolectar (ver `entidades/recoleccion.ts`), en %: la skill `recoleccion` lo sube.
	ritmoDeRecoleccion: {
		base: () => ({ valor: RITMO_DE_RECOLECCION_BASE, descripcion: `base ${ RITMO_DE_RECOLECCION_BASE }` }),
		minimo: 10,
	},
	// La chance de forzar una cerradura con una ganzúa, antes de su dificultad (ver `acciones/Cerraduras.ts`), en %: la skill
	// `cerrajeria` lo sube (spec `specs/archivo/cerraduras-y-barreras.md`, BARD-6).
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
	// recetas (spec `specs/archivo/recetas-y-crafteo.md`, RCD-4).
	ritmoDeCrafteo: {
		base: () => ({ valor: RITMO_DE_CRAFTEO_BASE, descripcion: `base ${ RITMO_DE_CRAFTEO_BASE }` }),
		minimo: 10,
	},
};
