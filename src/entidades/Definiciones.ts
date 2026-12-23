import { congelarDefinicion } from './congelarDefinicion';
import Entidad from './Entidad';
import EntidadRepository from './EntidadRepository';
import { Facciones } from './Facciones';
import { RegistroDeCuerpos } from './RegistroDeCuerpos';
import { RegistroDeRecetas } from './crafteo/RegistroDeRecetas';
import { RegistroDeEncargos } from './encargos/RegistroDeEncargos';
import { RegistroDeEfectos } from './efectos/RegistroDeEfectos';
import { RegistroDeNecesidades } from './necesidades/RegistroDeNecesidades';
import { RegistroDeRazas } from './razas/RegistroDeRazas';
import { RegistroDeSkills } from './skills/RegistroDeSkills';
import { RegistroDeTraits } from './traits/RegistroDeTraits';
import { RegistroDeTrasfondos } from './trasfondos/RegistroDeTrasfondos';
import { RegistroDePersonajes } from './creacion/RegistroDePersonajes';
import { RegistroDeBiomas } from '../mapa/biomas/RegistroDeBiomas';
import { RegistroDeLocaciones } from '../mapa/locaciones/RegistroDeLocaciones';
import { RegistroDeBotin } from '../mapa/locaciones/RegistroDeBotin';
import { RegistroDeEncuentros } from '../mapa/locaciones/RegistroDeEncuentros';
import { RegistroDeHabitaciones } from '../mapa/dungeon/RegistroDeHabitaciones';
import { RegistroDeHechizos } from './magia/RegistroDeHechizos';

/**
 * Registro de las definiciones de los datos, compartidas y congeladas, por id (y, al recargar, de las facciones, los
 * efectos, las skills, las necesidades, las recetas, las razas, los traits, los trasfondos, los personajes armados, los biomas, las locaciones, los hechizos, las formas de las habitaciones, los cuerpos, los grupos de enemigos, las tablas de botín y los encargos). Las carga al importarse: un error en
 * los datos aparece al arrancar. Las instancias de actores (`Actor`) buscan acá su definición cada vez que leen un
 * dato, así que `recargar` (por ejemplo, después de rebalancear los datos) llega también a los actores existentes.
 */
export default class Definiciones {

	private static definiciones = new Map<string, Entidad>();
	private static abstractas = new Set<string>();
	/** Cambia en cada `recargar`: lo que se calcula de los datos (los flags de un actor con traits) se cachea con ella. */
	private static versionActual = 0;

	/**
	 * Vuelve a cargar las definiciones desde `EntidadRepository`. Los actores ven los datos nuevos; los tiles siguen
	 * guardando las definiciones de terreno y feature que tenían hasta que se les asigne otra.
	 */
	public static recargar(): void {
		const { definiciones, abstractas, facciones, efectos, skills, necesidades, recetas, razas, traits, trasfondos, personajes, biomas, locaciones, hechizos, habitaciones, cuerpos, encuentros, botin, encargos } = EntidadRepository.obtenerDefiniciones();
		Definiciones.definiciones = new Map(definiciones.map((definicion) => [definicion.id, congelarDefinicion(definicion)]));
		Definiciones.abstractas = new Set(abstractas);
		// Un repositorio de prueba puede no tener facciones, efectos, skills, necesidades, recetas, razas, traits, trasfondos, personajes armados, biomas, locaciones, hechizos, formas de habitaciones, cuerpos, grupos de enemigos, tablas de botín ni encargos.
		Facciones.cargar(facciones ?? []);
		RegistroDeEfectos.cargar(efectos ?? []);
		RegistroDeSkills.cargar(skills ?? []);
		RegistroDeNecesidades.cargar(necesidades ?? []);
		RegistroDeRecetas.cargar(recetas ?? []);
		RegistroDeRazas.cargar(razas ?? []);
		RegistroDeTraits.cargar(traits ?? []);
		RegistroDeTrasfondos.cargar(trasfondos ?? []);
		RegistroDePersonajes.cargar(personajes ?? []);
		RegistroDeBiomas.cargar(biomas ?? []);
		RegistroDeLocaciones.cargar(locaciones ?? []);
		RegistroDeHechizos.cargar(hechizos ?? []);
		RegistroDeHabitaciones.cargar(habitaciones ?? []);
		RegistroDeCuerpos.cargar(cuerpos ?? []);
		RegistroDeEncuentros.cargar(encuentros ?? []);
		RegistroDeBotin.cargar(botin ?? []);
		RegistroDeEncargos.cargar(encargos ?? []);
		Definiciones.versionActual++;
	}

	/** Cambia en cada `recargar`. */
	public static get version(): number {
		return Definiciones.versionActual;
	}

	/** Si hay una definición con ese id que se pueda usar. */
	public static existe(id: string): boolean {
		return Definiciones.definiciones.has(id);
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

	/** Todas las definiciones que se pueden usar (sin las abstractas), en el orden de los datos. */
	public static todas(): Entidad[] {
		return [...Definiciones.definiciones.values()];
	}

}

Definiciones.recargar();
