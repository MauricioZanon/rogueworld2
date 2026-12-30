import { DatosSkill } from '../../datos/esquemas/skills';
import { estaRoto } from '../durabilidad';
import type Entidad from '../Entidad';
import type { Modificador, Stat } from '../stats/tipos';
import { nivelDeExperiencia } from './niveles';
import { IDS_SKILLS, RegistroDeSkills } from './RegistroDeSkills';

/**
 * Lo que dan las skills (SKM-4, SKM-5): modificadores que `Stats` suma a los guardados en cada lectura. No se guardan
 * ni se sincronizan: salen del nivel de cada skill y del equipo que tiene puesto ahora, así que cambiar de arma o
 * subir de nivel se ve en el acto, también en una copia simulada (`simularEquipo`). Sin dependencias de `Stats`, que
 * lo importa.
 */

/** La fuente de los modificadores de una skill. */
export function fuenteDeLaSkill(id: string): string {
	return `skill:${ id }`;
}

/**
 * Con qué skill ataca: la del arma de la mano principal (también al disparar con ella) o, sin arma o con una rota, `unarmed`. En la
 * vista de un ataque arrojado (`arrojando`, ver `vistaDelAtaque` en `entidades/distancia.ts`), `throwing`.
 */
export function skillDelAtaque(entidad: Entidad): string {
	if (entidad.arrojando) return IDS_SKILLS.arrojar;
	const arma = entidad.inventarioComp?.equipo?.manoPrincipal;
	return (estaRoto(arma) ? undefined : arma?.armaComp?.skill) ?? IDS_SKILLS.desarmado;
}

/** Si la skill da su bonificación ahora (ver `aplica` en `datos/esquemas/skills.ts`). */
export function aplicaAhora(entidad: Entidad, skill: DatosSkill): boolean {
	switch (skill.aplica) {
		case 'siempre':
			return true;
		case 'ataque':
			return skillDelAtaque(entidad) === skill.id;
		case 'equipo':
			return Object.values(entidad.inventarioComp?.equipo ?? {})
				.some((item) => !estaRoto(item) && (item?.armaduraComp?.skill === skill.id || item?.armaComp?.skill === skill.id));
		case 'crafteo':
			return entidad.crafteando === skill.id;
		case 'hechizo':
			return entidad.lanzando === skill.id;
	}
}

/** Lo que da la skill en ese nivel: una suma de `valor × nivel` por cada bonificación, con el nombre `<nombre> <nivel>`. */
export function modificadoresDeLaSkill(skill: DatosSkill, nivel: number): Modificador[] {
	return skill.porNivel.map(({ stat, valor }) => ({
		fuente: fuenteDeLaSkill(skill.id),
		nombre: `${ skill.nombre } ${ nivel }`,
		stat,
		tipo: 'suma',
		valor: valor * nivel,
	}));
}

/**
 * La puntería que da la skill del ataque con un arma `mitadDeSkill` (la ballesta: ARMA-2 de `specs/archivo/60-materiales-y-equipo.md`): la mitad, hacia
 * abajo. Lo demás (el crítico), entero.
 */
function conElArma(entidad: Entidad, skill: DatosSkill, modificadores: Modificador[]): Modificador[] {
	if (skill.aplica !== 'ataque' || entidad.arrojando || !entidad.inventarioComp?.equipo?.manoPrincipal?.armaComp?.mitadDeSkill) return modificadores;
	return modificadores.map((modificador) => (modificador.stat === 'punteria' ? { ...modificador, valor: Math.floor(modificador.valor / 2) } : modificador));
}

/** Los modificadores de las skills con nivel que aplican ahora, en el orden de los datos. Con `stat`, solo mira las que lo cambian. */
export function modificadoresDeSkills(entidad: Entidad, stat?: Stat): Modificador[] {
	const experiencias = entidad.skills;
	if (!experiencias) return [];
	return (stat === undefined ? RegistroDeSkills.todas() : RegistroDeSkills.queCambian(stat)).flatMap((skill) => {
		const nivel = nivelDeExperiencia(experiencias[skill.id] ?? 0);
		return nivel > 0 && aplicaAhora(entidad, skill) ? conElArma(entidad, skill, modificadoresDeLaSkill(skill, nivel)) : [];
	});
}
