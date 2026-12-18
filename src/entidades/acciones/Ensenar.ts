import { Eventos } from '../../utils/eventos/Eventos';
import { Actividades } from '../actividades/Actividades';
import { pagar } from '../comercio';
import { aprenderRecetas } from '../crafteo/conocimiento';
import type Entidad from '../Entidad';
import { aprenderHechizos } from '../magia/conocimiento';
import { leccionDe } from '../maestros';

/**
 * Aprender de un maestro (spec `specs/archivo/32-aldeas-npc-y-comercio.md`, MAE-2 y MAE-3). Si no se puede (`leccionesDe` da el motivo), devuelven
 * `false` sin hacer nada.
 */

/** Paga la receta y la aprende en el acto (`aprenderRecetas` con el maestro, que avisa). Consume el turno. */
export function aprenderReceta(alumno: Entidad, maestro: Entidad, receta: string): boolean {
	const leccion = leccionDe(maestro, alumno, 'receta', receta);
	if (!leccion || leccion.motivo) return false;
	pagar(alumno, maestro, leccion.precio);
	aprenderRecetas(alumno, [receta], undefined, maestro);
	return true;
}

/**
 * Paga el hechizo y lo aprende en el acto (MAEH-3 de `specs/archivo/35-aprender-hechizos.md`: `aprenderHechizos` con el maestro, que avisa).
 * Consume el turno.
 */
export function aprenderHechizo(alumno: Entidad, maestro: Entidad, hechizo: string): boolean {
	const leccion = leccionDe(maestro, alumno, 'hechizo', hechizo);
	if (!leccion || leccion.motivo) return false;
	pagar(alumno, maestro, leccion.precio);
	aprenderHechizos(alumno, [hechizo], { maestro });
	return true;
}

/**
 * Paga la lección de la skill (el nivel siguiente) y empieza la actividad `leccion`, que al terminar la sube. Con algo que
 * impide empezarla (un enemigo a la vista), no paga. Devuelve si la empezó: no consume el turno (los pasos los da el
 * `EventManager`). Emite `leccion`.
 */
export function tomarLeccion(alumno: Entidad, maestro: Entidad, skill: string): boolean {
	const leccion = leccionDe(maestro, alumno, 'skill', skill);
	if (!leccion || leccion.motivo || leccion.tipo !== 'skill') return false;
	const opciones = { recurso: skill, nivel: leccion.nivel };
	if (Actividades.motivoParaEmpezar(alumno, 'leccion', opciones) !== undefined) return false;
	pagar(alumno, maestro, leccion.precio);
	Actividades.empezar(alumno, 'leccion', opciones);
	Eventos.emitir('leccion', { alumno, maestro, skill: leccion.skill, nivel: leccion.nivel, precio: leccion.precio });
	return true;
}
