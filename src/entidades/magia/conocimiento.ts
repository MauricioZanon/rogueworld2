import { DatosHechizo } from '../../datos/esquemas/hechizos';
import { Eventos } from '../../utils/eventos/Eventos';
import type Entidad from '../Entidad';
import type Item from '../Item';
import { nivelDeExperiencia } from '../skills/niveles';
import { RegistroDeSkills } from '../skills/RegistroDeSkills';
import { trasfondoDe } from '../trasfondos/trasfondos';
import { RegistroDeHechizos } from './RegistroDeHechizos';

/**
 * Qué hechizos conoce un actor y cómo aprende otros (spec `specs/archivo/35-aprender-hechizos.md`, punto 1). Conoce los de su trasfondo (se
 * deducen de los datos) y los que aprendió (`hechizosAprendidos`, el único estado). Aprender uno difícil pide el `nivel` de su
 * escuela. No depende de `Skills`: lee el nivel con `niveles.ts`.
 */

export const YA_LO_CONOCE = 'You already know it.';

/** De dónde aprendió los hechizos: el libro o el pergamino que leyó, el maestro que se los enseñó o el santuario (el id de la feature). */
export type OrigenDelAprendizaje = { libro?: Item; maestro?: Entidad; santuario?: string };

function nivelDe(actor: Entidad, skill: string): number {
	return nivelDeExperiencia(actor.skills?.[skill] ?? 0);
}

/**
 * Si el actor conoce el hechizo (CONH-2): es de su trasfondo, de su definición (`hechizosIniciales`, MAGN-1 de
 * `specs/archivo/38-contenido-magico.md`) o lo aprendió.
 */
export function conoceHechizo(actor: Entidad, id: string): boolean {
	return !!trasfondoDe(actor)?.hechizos?.includes(id) || !!actor.hechizosIniciales?.includes(id) || !!actor.hechizosAprendidos?.includes(id);
}

/** Los hechizos que conoce (CONH-2): los de su trasfondo, los de su definición y después los aprendidos, en ese orden, sin repetir. */
export function hechizosConocidos(actor: Entidad): DatosHechizo[] {
	const ids = [...new Set([...(trasfondoDe(actor)?.hechizos ?? []), ...(actor.hechizosIniciales ?? []), ...(actor.hechizosAprendidos ?? [])])];
	return ids.filter((id) => RegistroDeHechizos.existe(id)).map((id) => RegistroDeHechizos.obtener(id));
}

/** `You need elements 2 to learn fireball.`, si al actor le falta el nivel de la escuela para aprender el hechizo; si no, `undefined`. */
export function motivoPorElNivel(actor: Entidad, hechizo: DatosHechizo): string | undefined {
	if (hechizo.nivel === undefined || nivelDe(actor, hechizo.escuela) >= hechizo.nivel) return undefined;
	return `You need ${ RegistroDeSkills.obtener(hechizo.escuela).nombre } ${ hechizo.nivel } to learn ${ hechizo.nombre }.`;
}

/** Por qué el actor no puede aprender el hechizo ahora (CONH-3): ya lo conoce o le falta el nivel de la escuela. */
export function motivoParaAprenderHechizo(actor: Entidad, hechizo: DatosHechizo): string | undefined {
	if (conoceHechizo(actor, hechizo.id)) return YA_LO_CONOCE;
	return motivoPorElNivel(actor, hechizo);
}

/** Los hechizos de esos ids que el actor puede aprender ahora, en ese orden. Lanza `Hechizo desconocido` con un id que no existe. */
export function hechizosQuePuedeAprender(actor: Entidad, ids: readonly string[]): DatosHechizo[] {
	return [...new Set(ids)].map((id) => RegistroDeHechizos.obtener(id)).filter((hechizo) => motivoParaAprenderHechizo(actor, hechizo) === undefined);
}

/**
 * Por qué el actor no puede aprender ninguno de esos hechizos (lo que enseña un grimorio o un santuario), o `undefined` si puede
 * aprender alguno: el motivo de nivel del primero que no conoce o, si los conoce todos, `todos`.
 */
export function motivoParaNoAprenderNinguno(actor: Entidad, ids: readonly string[], todos: string): string | undefined {
	if (hechizosQuePuedeAprender(actor, ids).length > 0) return undefined;
	const desconocido = ids.map((id) => RegistroDeHechizos.obtener(id)).find((hechizo) => !conoceHechizo(actor, hechizo.id));
	return desconocido ? motivoPorElNivel(actor, desconocido) : todos;
}

/**
 * Le enseña los hechizos que puede aprender (CONH-4): los agrega a `hechizosAprendidos`, en ese orden, y emite
 * `aprenderHechizos` con el origen si aprendió alguno. Devuelve los nuevos.
 */
export function aprenderHechizos(actor: Entidad, ids: readonly string[], origen: OrigenDelAprendizaje = {}): DatosHechizo[] {
	const nuevos = hechizosQuePuedeAprender(actor, ids);
	if (nuevos.length === 0) return [];
	actor.hechizosAprendidos = [...(actor.hechizosAprendidos ?? []), ...nuevos.map(({ id }) => id)];
	const { libro, maestro, santuario } = origen;
	Eventos.emitir('aprenderHechizos', {
		actor, hechizos: nuevos, ...(libro ? { libro } : {}), ...(maestro ? { maestro } : {}), ...(santuario ? { santuario } : {}),
	});
	return nuevos;
}
