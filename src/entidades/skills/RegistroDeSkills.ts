import { DatosSkill } from '../../datos/esquemas/skills';

/**
 * Las skills que el código usa por su id: un test verifica que existan en los datos con el `aplica` que se espera.
 * `unarmed` es la skill del ataque sin arma; `dodge`, la que se practica al recibir un ataque; `throwing`, la de
 * arrojar un item (ver `entidades/distancia.ts`); `gathering`, la que se practica al recolectar (ver `entidades/recoleccion.ts`); `fishing`, la que
 * se practica con la caña (ver `entidades/pesca.ts`); `stealth`, la que se practica andando
 * sigiloso y con los golpes a traición (ver `entidades/sigilo.ts`); `speechcraft` y
 * `animal_handling`, las que se practican tratando con la gente y cuidando animales (ver `entidades/seguidores.ts`).
 */
export const IDS_SKILLS = Object.freeze({
	desarmado: 'unarmed',
	esquiva: 'dodge',
	arrojar: 'throwing',
	recoleccion: 'gathering',
	pesca: 'fishing',
	cerrajeria: 'lockpicking',
	sigilo: 'stealth',
	trato: 'speechcraft',
	animales: 'animal_handling',
} as const);

/**
 * Las skills de `skills.json`, por id y en el orden de los datos, congeladas. Las carga `Definiciones.recargar`. No
 * depende de nada más que de los tipos de los datos: así la importan `Definiciones` y `Stats` sin ciclos (las
 * operaciones sobre los actores están en `Skills`).
 */
export class RegistroDeSkills {

	private static skills = new Map<string, DatosSkill>();
	/** Las que cambian cada stat, en el orden de los datos: se pregunta en cada lectura de un stat. */
	private static porStat = new Map<string, readonly DatosSkill[]>();

	public static cargar(skills: DatosSkill[]): void {
		RegistroDeSkills.skills = new Map(skills.map((skill) => [skill.id, congelar(copiar(skill))]));
		RegistroDeSkills.porStat.clear();
	}

	/** Las que dan una bonificación a ese stat, en el orden de los datos. */
	public static queCambian(stat: string): readonly DatosSkill[] {
		let skills = RegistroDeSkills.porStat.get(stat);
		if (!skills) {
			skills = RegistroDeSkills.todas().filter(({ porNivel }) => porNivel.some((bonificacion) => bonificacion.stat === stat));
			RegistroDeSkills.porStat.set(stat, skills);
		}
		return skills;
	}

	/** Lanza `Skill desconocida: <id>` si no existe. */
	public static obtener(id: string): DatosSkill {
		const skill = RegistroDeSkills.skills.get(id);
		if (!skill) {
			throw new Error(`Skill desconocida: ${ id }`);
		}
		return skill;
	}

	public static existe(id: string): boolean {
		return RegistroDeSkills.skills.has(id);
	}

	/** Todas, en el orden de los datos (el de la pantalla del personaje). */
	public static todas(): DatosSkill[] {
		return [...RegistroDeSkills.skills.values()];
	}

}

/** Una copia de datos planos (JSON): quien cargó las skills puede seguir modificando las suyas. */
function copiar<T>(datos: T): T {
	return JSON.parse(JSON.stringify(datos)) as T;
}

function congelar<T>(valor: T): T {
	if (valor && typeof valor === 'object') {
		Object.values(valor).forEach(congelar);
		Object.freeze(valor);
	}
	return valor;
}
