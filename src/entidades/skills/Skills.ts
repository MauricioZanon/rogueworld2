import { Eventos } from '../../utils/eventos/Eventos';
import { avisarLoQueEnsenaLaPractica } from '../crafteo/conocimiento';
import type Entidad from '../Entidad';
import { Stats } from '../stats/stats';
import { NIVEL_MAXIMO_DE_SKILL, experienciaParaNivel, nivelDeExperiencia } from './niveles';
import { RegistroDeSkills } from './RegistroDeSkills';

export { NIVEL_MAXIMO_DE_SKILL, experienciaParaNivel, nivelDeExperiencia };
export { skillDelAtaque, aplicaAhora, modificadoresDeLaSkill } from './bonificaciones';

/** Cuánta experiencia da cada práctica antes del `aprendizaje`. */
export const PRACTICA_POR_USO = 1;

/** Dónde está una skill: su nivel, su experiencia y el tramo hacia el próximo nivel. */
export type ProgresoDeSkill = {
	nivel: number,
	experiencia: number,
	/** La experiencia del nivel actual. */
	desde: number,
	/** La del próximo; en el máximo, `null`. */
	hasta: number | null,
	/** De 0 a 1, cuánto del tramo hizo; en el máximo, 1. */
	fraccion: number,
};

/** Sin errores de redondeo al sumar prácticas de 1.2... */
function redondear(valor: number): number {
	return Math.round(valor * 1e6) / 1e6;
}

/**
 * Las skills de un actor (spec `specs/archivo/12-skills-y-practica.md`): suben al usarlas. El estado es solo la experiencia de
 * cada una (`actor.skills`); el nivel se deduce de ella (`niveles.ts`) y lo que dan, de su nivel y del equipo
 * (`bonificaciones.ts`, que `Stats` suma en cada lectura).
 */
export const Skills = {

	/** La experiencia de la skill (0 si nunca la practicó). */
	experiencia(entidad: Entidad, id: string): number {
		return entidad.skills?.[id] ?? 0;
	},

	nivel(entidad: Entidad, id: string): number {
		return nivelDeExperiencia(Skills.experiencia(entidad, id));
	},

	progreso(entidad: Entidad, id: string): ProgresoDeSkill {
		const experiencia = Skills.experiencia(entidad, id);
		const nivel = nivelDeExperiencia(experiencia);
		const desde = experienciaParaNivel(nivel);
		if (nivel >= NIVEL_MAXIMO_DE_SKILL) {
			return { nivel, experiencia, desde, hasta: null, fraccion: 1 };
		}
		const hasta = experienciaParaNivel(nivel + 1);
		return { nivel, experiencia, desde, hasta, fraccion: (experiencia - desde) / (hasta - desde) };
	},

	/**
	 * Si el actor la descubrió (MEN-4 de `specs/mejoras-menores.md`): tiene algún nivel o, al menos, el 1 % del primero, lo que se ve como avance. La
	 * pantalla del personaje solo muestra estas. No es estado aparte: sale de la experiencia.
	 */
	descubierta(entidad: Entidad, id: string): boolean {
		const { nivel, fraccion } = Skills.progreso(entidad, id);
		return nivel > 0 || Math.floor(fraccion * 100) > 0;
	},

	/**
	 * El actor practica la skill (SKM-3): suma `puntos × aprendizaje / 100` a su experiencia, sin pasar de la del nivel
	 * `hasta` (por defecto, el máximo; un manual enseña hasta el suyo: LIBR-1 de `specs/archivo/60-materiales-y-equipo.md`). Si subió de nivel, emite `skillSubio` una vez, con el nivel nuevo, y lo devuelve; si no, `null`. No usa el
	 * `RNG`. Lanza `Skill desconocida` si la skill no existe.
	 */
	practicar(actor: Entidad, id: string, puntos = PRACTICA_POR_USO, hasta = NIVEL_MAXIMO_DE_SKILL): number | null {
		const skill = RegistroDeSkills.obtener(id);
		const antes = Skills.nivel(actor, id);
		const conocida = Skills.descubierta(actor, id);
		if (antes >= Math.min(hasta, NIVEL_MAXIMO_DE_SKILL)) return null;
		const ganancia = puntos * Stats.valor(actor, 'aprendizaje') / 100;
		const tope = experienciaParaNivel(Math.min(hasta, NIVEL_MAXIMO_DE_SKILL));
		actor.skills = { ...(actor.skills ?? {}), [id]: Math.min(tope, redondear(Skills.experiencia(actor, id) + ganancia)) };
		if (!conocida && Skills.descubierta(actor, id)) Eventos.emitir('skillDescubierta', { actor, skill });
		const despues = Skills.nivel(actor, id);
		if (despues === antes) return null;
		Eventos.emitir('skillSubio', { actor, skill, nivel: despues });
		avisarLoQueEnsenaLaPractica(actor, id, antes, despues);
		return despues;
	},

	/**
	 * Sube la skill hasta ese nivel (una lección, MAE-3 de `specs/archivo/32-aldeas-npc-y-comercio.md`): si su experiencia es menor que la
	 * del nivel, pasa a ser esa, y avisa como `practicar` (`skillSubio` y lo que enseña la práctica). Devuelve el nivel nuevo, o
	 * `null` si ya estaba ahí. No depende del `aprendizaje`: lo que tarda la lección, sí.
	 */
	subirHasta(actor: Entidad, id: string, nivel: number): number | null {
		const skill = RegistroDeSkills.obtener(id);
		const antes = Skills.nivel(actor, id);
		const objetivo = Math.min(nivel, NIVEL_MAXIMO_DE_SKILL);
		if (antes >= objetivo) return null;
		const conocida = Skills.descubierta(actor, id);
		actor.skills = { ...(actor.skills ?? {}), [id]: experienciaParaNivel(objetivo) };
		if (!conocida) Eventos.emitir('skillDescubierta', { actor, skill });
		Eventos.emitir('skillSubio', { actor, skill, nivel: objetivo });
		avisarLoQueEnsenaLaPractica(actor, id, antes, objetivo);
		return objetivo;
	},

	/**
	 * Pone la skill en ese nivel, también para bajarla (DBGJ-6 de `specs/archivo/menu-de-debug.md`): la experiencia pasa a ser la del
	 * inicio del nivel (en 0, la skill sale del registro). Al subir, avisa como `subirHasta`. Lanza `Skill desconocida` si la
	 * skill no existe.
	 */
	fijarNivel(actor: Entidad, id: string, nivel: number): void {
		RegistroDeSkills.obtener(id);
		const objetivo = Math.max(0, Math.min(nivel, NIVEL_MAXIMO_DE_SKILL));
		if (objetivo > Skills.nivel(actor, id)) {
			Skills.subirHasta(actor, id, objetivo);
			return;
		}
		const skills = { ...(actor.skills ?? {}) };
		if (objetivo === 0) {
			delete skills[id];
		} else {
			skills[id] = experienciaParaNivel(objetivo);
		}
		actor.skills = skills;
	},

};
