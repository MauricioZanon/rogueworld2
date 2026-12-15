import { DatosSkill } from '../../datos/esquemas/skills';

/**
 * Las skills que el código usa por su id: un test verifica que existan en los datos con el `aplica` que se espera.
 * `desarmado` es la skill del ataque sin arma; `esquiva`, la que se practica al recibir un ataque; `arrojar`, la de
 * arrojar un item (ver `entidades/distancia.ts`); `recoleccion`, la que se practica al recolectar (ver `entidades/recoleccion.ts`); `sigilo`, la que se practica andando
 * sigiloso y con los golpes a traición (ver `entidades/sigilo.ts`).
 */
export const IDS_SKILLS = Object.freeze({
	desarmado: 'desarmado',
	esquiva: 'esquiva',
	arrojar: 'arrojar',
	recoleccion: 'recoleccion',
	cerrajeria: 'cerrajeria',
	sigilo: 'sigilo',
} as const);

/**
 * Las skills de `skills.json`, por id y en el orden de los datos, congeladas. Las carga `Definiciones.recargar`. No
 * depende de nada más que de los tipos de los datos: así la importan `Definiciones` y `Stats` sin ciclos (las
 * operaciones sobre los actores están en `Skills`).
 */
export class RegistroDeSkills {

	private static skills = new Map<string, DatosSkill>();

	public static cargar(skills: DatosSkill[]): void {
		RegistroDeSkills.skills = new Map(skills.map((skill) => [skill.id, congelar(copiar(skill))]));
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
