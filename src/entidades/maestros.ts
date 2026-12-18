import type { DatosHechizo } from '../datos/esquemas/hechizos';
import type { DatosReceta } from '../datos/esquemas/recetas';
import { motivoParaNoTratar, monedasDe, nombreDe } from './comercio';
import { conoceReceta } from './crafteo/conocimiento';
import { RegistroDeRecetas } from './crafteo/RegistroDeRecetas';
import type Entidad from './Entidad';
import { motivoParaAprenderHechizo } from './magia/conocimiento';
import { RegistroDeHechizos } from './magia/RegistroDeHechizos';
import type { DatosSkill } from '../datos/esquemas/skills';
import { RegistroDeSkills } from './skills/RegistroDeSkills';
import { Skills } from './skills/Skills';
import { Stats } from './stats/stats';

/**
 * Los maestros (spec `specs/archivo/32-aldeas-npc-y-comercio.md`, punto 5): qué enseña cada uno, cuánto cobra y por qué no se puede aprender algo.
 * Una receta se aprende en el acto; una skill, con una lección (la actividad `leccion`), un nivel por vez. Sin dependencias de
 * `Acciones`: la usan las acciones (`acciones/Ensenar.ts`) y la vista.
 */

/** Lo que dura la lección de un nivel, por el nivel al que lleva (con 100 de `aprendizaje`): 30 minutos de juego. */
export const TIEMPO_DE_LECCION = 30 * 60 * 1000;
const PRECIO_BASE_DE_RECETA = 10;
const PRECIO_POR_NIVEL_DE_RECETA = 10;
const PRECIO_POR_NIVEL_DE_LECCION = 15;
const PRECIO_BASE_DE_HECHIZO = 20;
const PRECIO_POR_DIFICULTAD_DE_HECHIZO = 2;
const PRECIO_POR_NIVEL_DE_HECHIZO = 15;

/** Lo que cobra un maestro por una receta (MAE-1): 10 + 10 por el nivel de su skill. */
export function precioDeReceta(receta: DatosReceta): number {
	return PRECIO_BASE_DE_RECETA + (PRECIO_POR_NIVEL_DE_RECETA * (receta.nivel ?? 0));
}

/**
 * Lo que cobra un maestro por un hechizo (MAEH-2 de `specs/archivo/35-aprender-hechizos.md`): 20 + 2 por su dificultad + 15 por el nivel de la
 * escuela que pide.
 */
export function precioDeHechizo(hechizo: DatosHechizo): number {
	return PRECIO_BASE_DE_HECHIZO + (PRECIO_POR_DIFICULTAD_DE_HECHIZO * hechizo.dificultad) + (PRECIO_POR_NIVEL_DE_HECHIZO * (hechizo.nivel ?? 0));
}

/** Lo que cobra un maestro por la lección que lleva una skill a ese nivel (MAE-1): 15 por nivel. */
export function precioDeLeccion(nivel: number): number {
	return PRECIO_POR_NIVEL_DE_LECCION * nivel;
}

/** Lo que dura la lección que lleva una skill a ese nivel (MAE-3): menos con más `aprendizaje`. */
export function duracionDeLeccion(alumno: Entidad, nivel: number): number {
	return Math.round(TIEMPO_DE_LECCION * nivel * 100 / Stats.valor(alumno, 'aprendizaje'));
}

/** Lo que enseña un maestro, con su precio y, si no se puede ahora, el motivo. */
export type Leccion =
	| { tipo: 'receta'; receta: DatosReceta; precio: number; motivo?: string }
	| { tipo: 'skill'; skill: DatosSkill; nivel: number; precio: number; duracion: number; motivo?: string }
	| { tipo: 'hechizo'; hechizo: DatosHechizo; precio: number; motivo?: string };

/** Qué se aprende de un maestro: una receta, una skill o un hechizo. */
export type TipoDeLeccion = Leccion['tipo'];

/** El id de lo que enseña la lección: la receta, la skill o el hechizo. */
export function idDeLeccion(leccion: Leccion): string {
	if (leccion.tipo === 'receta') return leccion.receta.id;
	return leccion.tipo === 'skill' ? leccion.skill.id : leccion.hechizo.id;
}

/** Por qué el alumno no puede aprender nada del otro ahora (no enseña, lejos, dormido, hostil), o `undefined`. */
export function motivoParaNoAprender(alumno: Entidad, maestro: Entidad): string | undefined {
	if (!maestro.maestro || !maestro.inventarioComp) return 'They don\'t teach.';
	if (!alumno.inventarioComp) return 'You can\'t pay.';
	return motivoParaNoTratar(alumno, maestro, 'teach you');
}

function motivoPorElPrecio(alumno: Entidad, precio: number): string | undefined {
	const monedas = monedasDe(alumno);
	return precio > monedas ? `You need ${ precio } coins; you have ${ monedas }.` : undefined;
}

/**
 * Lo que enseña el maestro al alumno (MAE-1, MAEH-2), en el orden de los datos: primero las recetas, después las skills y por
 * último los hechizos, cada uno con su precio y su motivo si no se puede (ya la conoce, ya llegó al nivel que enseña, le falta el
 * nivel de la escuela, no le alcanzan las monedas o lo general de `motivoParaNoAprender`).
 */
export function leccionesDe(maestro: Entidad, alumno: Entidad): Leccion[] {
	const datos = maestro.maestro;
	if (!datos) return [];
	const general = motivoParaNoAprender(alumno, maestro);
	const recetas: Leccion[] = (datos.recetas ?? []).map((id) => {
		const receta = RegistroDeRecetas.obtener(id);
		const precio = precioDeReceta(receta);
		const motivo = (conoceReceta(alumno, receta) ? 'You already know it.' : undefined) ?? general ?? motivoPorElPrecio(alumno, precio);
		return { tipo: 'receta', receta, precio, ...(motivo ? { motivo } : {}) };
	});
	const skills: Leccion[] = (datos.skills ?? []).map(({ id, hasta }) => {
		const skill = RegistroDeSkills.obtener(id);
		const actual = Skills.nivel(alumno, id);
		const nivel = Math.min(actual + 1, hasta);
		const precio = precioDeLeccion(nivel);
		const masAlla = actual >= hasta ? `The ${ nombreDe(maestro) } can't teach you more ${ skill.nombre }.` : undefined;
		const motivo = masAlla ?? general ?? motivoPorElPrecio(alumno, precio);
		return { tipo: 'skill', skill, nivel, precio, duracion: duracionDeLeccion(alumno, nivel), ...(motivo ? { motivo } : {}) };
	});
	const hechizos: Leccion[] = (datos.hechizos ?? []).map((id) => {
		const hechizo = RegistroDeHechizos.obtener(id);
		const precio = precioDeHechizo(hechizo);
		const motivo = motivoParaAprenderHechizo(alumno, hechizo) ?? general ?? motivoPorElPrecio(alumno, precio);
		return { tipo: 'hechizo', hechizo, precio, ...(motivo ? { motivo } : {}) };
	});
	return [...recetas, ...skills, ...hechizos];
}

/** La lección de esa receta (`tipo: 'receta'`), esa skill o ese hechizo, o `undefined` si el maestro no la enseña. */
export function leccionDe(maestro: Entidad, alumno: Entidad, tipo: TipoDeLeccion, id: string): Leccion | undefined {
	return leccionesDe(maestro, alumno).find((leccion) => leccion.tipo === tipo && idDeLeccion(leccion) === id);
}

/** Por qué no puede aprender esa receta, esa skill o ese hechizo del maestro, o `undefined`. */
export function motivoParaNoAprenderDe(alumno: Entidad, maestro: Entidad, tipo: TipoDeLeccion, id: string): string | undefined {
	const leccion = leccionDe(maestro, alumno, tipo, id);
	if (!leccion) return motivoParaNoAprender(alumno, maestro) ?? `The ${ nombreDe(maestro) } doesn't teach that.`;
	return leccion.motivo;
}
