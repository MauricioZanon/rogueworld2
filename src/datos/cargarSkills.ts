import { cargarLista } from './cargarLista';
import { DatosSkill, esquemaSkill } from './esquemas/skills';
import type { ArchivoDeDatos } from './index';

/** El nombre de los archivos de skills: `skills.json` o los de la carpeta `skills/`. */
export const TIPO_SKILLS = 'skills';

export type SkillsCargadas = {
	/** En el orden de los archivos: es el orden en que se muestran. */
	skills: DatosSkill[],
	/** Los problemas encontrados, con el archivo, el id y el campo, como los de `cargarDefiniciones`. */
	errores: string[],
};

/**
 * Valida las skills (`esquemaSkill`, spec `specs/archivo/12-skills-y-practica.md`): cada una con su esquema y que los ids no se
 * repitan. No lanza errores: los devuelve para que `cargarDefiniciones` los informe junto a los de las definiciones.
 */
export function cargarSkills(archivos: ArchivoDeDatos[]): SkillsCargadas {
	const { elementos, errores } = cargarLista(archivos, esquemaSkill, 'skills');
	return { skills: elementos, errores };
}
