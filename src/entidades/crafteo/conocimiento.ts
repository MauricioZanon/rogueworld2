import { DatosReceta } from '../../datos/esquemas/recetas';
import { Eventos } from '../../utils/eventos/Eventos';
import type Entidad from '../Entidad';
import type Item from '../Item';
import { nivelDeExperiencia } from '../skills/niveles';
import { RegistroDeSkills } from '../skills/RegistroDeSkills';
import { recetaDelTrasfondo } from '../trasfondos/trasfondos';
import { RegistroDeRecetas } from './RegistroDeRecetas';

/**
 * Qué recetas conoce un actor y cómo aprende otras (spec `specs/archivo/22-aprender-recetas.md`, punto 2). Conoce las iniciales de su
 * definición (`recetasIniciales`), las de su trasfondo, las que aprendió (`recetasAprendidas`, el único estado) y las que enseña la práctica
 * de una skill que ya alcanzó (`conPractica`). No depende de `Skills` (que lo llama al subir de nivel): lee el nivel con
 * `niveles.ts`.
 */

function nivelDe(actor: Entidad, skill: string): number {
	return nivelDeExperiencia(actor.skills?.[skill] ?? 0);
}

/** Si la conoce por sus datos, por su trasfondo (CRP-4 de `specs/archivo/28-creacion-de-personaje.md`) o porque la aprendió, sin contar la práctica. */
function conoceSinPractica(actor: Entidad, id: string): boolean {
	return !!actor.recetasIniciales?.includes(id) || recetaDelTrasfondo(actor, id) || !!actor.recetasAprendidas?.includes(id);
}

/** Si el actor conoce la receta (CON-1): es inicial, la aprendió o ya tiene el nivel de su skill con que la enseña la práctica. */
export function conoceReceta(actor: Entidad, receta: DatosReceta): boolean {
	if (conoceSinPractica(actor, receta.id)) return true;
	return receta.conPractica !== undefined && nivelDe(actor, receta.skill) >= receta.conPractica;
}

/** Las recetas que conoce, en el orden de los datos (CON-1). */
export function recetasConocidas(actor: Entidad): DatosReceta[] {
	return RegistroDeRecetas.todas().filter((receta) => conoceReceta(actor, receta));
}

/**
 * Le enseña las recetas que no conocía (CON-2): las agrega a `recetasAprendidas`, en ese orden, y emite `aprenderRecetas`
 * (con el `libro`, si las aprendió leyendo, o el `maestro`, si se las enseñó uno: MAE-2 de `specs/archivo/32-aldeas-npc-y-comercio.md`) si aprendió alguna. Devuelve las nuevas. Lanza `Receta desconocida` con un id
 * que no existe.
 */
export function aprenderRecetas(actor: Entidad, ids: readonly string[], libro?: Item, maestro?: Entidad): DatosReceta[] {
	const nuevas = [...new Set(ids)].map((id) => RegistroDeRecetas.obtener(id)).filter((receta) => !conoceReceta(actor, receta));
	if (nuevas.length === 0) return [];
	actor.recetasAprendidas = [...(actor.recetasAprendidas ?? []), ...nuevas.map(({ id }) => id)];
	Eventos.emitir('aprenderRecetas', { actor, recetas: nuevas, ...(libro ? { libro } : {}), ...(maestro ? { maestro } : {}) });
	return nuevas;
}

/** Las recetas que enseña la práctica de la skill, de menor a mayor nivel (a igual nivel, en el orden de los datos). */
export function recetasQueEnsenaLaPractica(skill: string): DatosReceta[] {
	return RegistroDeRecetas.todas()
		.filter((receta) => receta.skill === skill && receta.conPractica !== undefined)
		.sort((a, b) => a.conPractica - b.conPractica);
}

/**
 * La skill del actor subió de `antes` a `despues` (CON-3): emite `aprenderRecetas` con la skill y las recetas que la
 * práctica enseña en esos niveles y que no conocía por otra fuente, en el orden de los datos. No guarda nada: se deducen
 * del nivel. Lo llama `Skills.practicar`, después de `skillSubio`.
 */
export function avisarLoQueEnsenaLaPractica(actor: Entidad, skill: string, antes: number, despues: number): void {
	const nuevas = RegistroDeRecetas.todas().filter((receta) => (
		receta.skill === skill && receta.conPractica !== undefined
		&& receta.conPractica > antes && receta.conPractica <= despues
		&& !conoceSinPractica(actor, receta.id)
	));
	if (nuevas.length) Eventos.emitir('aprenderRecetas', { actor, recetas: nuevas, skill: RegistroDeSkills.obtener(skill) });
}
