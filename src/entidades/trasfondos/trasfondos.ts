import { DatosTrasfondo } from '../../datos/esquemas/trasfondos';
import type Entidad from '../Entidad';
import { NIVEL_MAXIMO_DE_SKILL } from '../skills/niveles';
import { RegistroDeRazas } from '../razas/RegistroDeRazas';
import { RegistroDeTrasfondos } from './RegistroDeTrasfondos';

/**
 * Lo que el trasfondo le da a un actor (spec `specs/archivo/28-creacion-de-personaje.md`, punto 2). El único estado es el id
 * (`actor.trasfondo`): los items y las skills se dan al crearlo (`EntidadFactory.crearEntidad`) y las recetas se leen de los
 * datos en cada uso (`conoceReceta`).
 */

/** Los datos del trasfondo del actor, o `undefined` si no tiene. */
export function trasfondoDe(entidad: Entidad): DatosTrasfondo | undefined {
	return entidad.trasfondo === undefined ? undefined : RegistroDeTrasfondos.obtener(entidad.trasfondo);
}

/** Si el trasfondo del actor le enseña la receta (CRP-4). */
export function recetaDelTrasfondo(entidad: Entidad, receta: string): boolean {
	return !!trasfondoDe(entidad)?.recetas?.includes(receta);
}

/**
 * El nivel inicial de cada skill (CRP-3): el de la raza más el del trasfondo, hasta el máximo. Por id, en el orden de la raza
 * y después el del trasfondo.
 */
export function nivelesIniciales(raza: string | undefined, trasfondo: string | undefined): Record<string, number> {
	const niveles: Record<string, number> = {};
	const sumar = (skills: Readonly<Record<string, number>> | undefined): void => {
		Object.entries(skills ?? {}).forEach(([skill, nivel]) => {
			niveles[skill] = Math.min(NIVEL_MAXIMO_DE_SKILL, (niveles[skill] ?? 0) + nivel);
		});
	};
	sumar(raza === undefined ? undefined : RegistroDeRazas.obtener(raza).skills);
	sumar(trasfondo === undefined ? undefined : RegistroDeTrasfondos.obtener(trasfondo).skills);
	return niveles;
}
