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
};
