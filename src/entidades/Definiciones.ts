import { congelarDefinicion } from './congelarDefinicion';
import Entidad from './Entidad';
import EntidadRepository from './EntidadRepository';
import { Facciones } from './Facciones';
import { RegistroDeEfectos } from './efectos/RegistroDeEfectos';
import { RegistroDeSkills } from './skills/RegistroDeSkills';

/**
 * Registro de las definiciones de los datos, compartidas y congeladas, por id (y, al recargar, de las facciones, los
 * efectos y las skills). Las carga al importarse: un error en
 * los datos aparece al arrancar. Las instancias de actores (`Actor`) buscan acá su definición cada vez que leen un
 * dato, así que `recargar` (por ejemplo, después de rebalancear los datos) llega también a los actores existentes.
 */
export default class Definiciones {

	private static definiciones = new Map<string, Entidad>();
	private static abstractas = new Set<string>();

	/**
	 * Vuelve a cargar las definiciones desde `EntidadRepository`. Los actores ven los datos nuevos; los tiles siguen
	 * guardando las definiciones de terreno y feature que tenían hasta que se les asigne otra.
	 */
	public static recargar(): void {
		const { definiciones, abstractas, facciones, efectos, skills } = EntidadRepository.obtenerDefiniciones();
		Definiciones.definiciones = new Map(definiciones.map((definicion) => [definicion.id, congelarDefinicion(definicion)]));
		Definiciones.abstractas = new Set(abstractas);
		// Un repositorio de prueba puede no tener facciones, efectos ni skills.
		Facciones.cargar(facciones ?? []);
		RegistroDeEfectos.cargar(efectos ?? []);
		RegistroDeSkills.cargar(skills ?? []);
	}

	/** La definición compartida e inmutable. Lanza un error si el id no existe o es de una definición abstracta. */
	public static obtener(id: string): Entidad {
		const definicion = Definiciones.definiciones.get(id);
		if (definicion) {
			return definicion;
		}
		if (Definiciones.abstractas.has(id)) {
			throw new Error(`${ id } es una definición abstracta: solo sirve para heredar de ella (copiaDe), no se puede usar`);
		}
		// Sin esto, el error sería un "Cannot read properties of undefined" lejos de la causa.
		throw new Error(`Entidad desconocida: ${ id }`);
	}

}

Definiciones.recargar();
