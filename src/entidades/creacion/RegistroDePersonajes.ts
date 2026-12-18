import { DatosPersonaje } from '../../datos/esquemas/personajes';

/**
 * Los personajes armados de `personajes.json`, por id y en orden, congelados (spec `specs/archivo/28-creacion-de-personaje.md`, CRD-5). Los
 * carga `Definiciones.recargar`. Sin dependencias más que los tipos de los datos (la elección que arma cada uno está en
 * `creacion.ts`).
 */
export class RegistroDePersonajes {

	private static personajes = new Map<string, DatosPersonaje>();

	public static cargar(personajes: DatosPersonaje[]): void {
		RegistroDePersonajes.personajes = new Map(personajes.map((personaje) => [personaje.id, congelar(copiar(personaje))]));
	}

	/** Lanza `Personaje desconocido: <id>` si no existe. */
	public static obtener(id: string): DatosPersonaje {
		const personaje = RegistroDePersonajes.personajes.get(id);
		if (!personaje) {
			throw new Error(`Personaje desconocido: ${ id }`);
		}
		return personaje;
	}

	public static existe(id: string): boolean {
		return RegistroDePersonajes.personajes.has(id);
	}

	/** Todos, en el orden de los datos (el de la ventana para elegir un personaje). */
	public static todos(): DatosPersonaje[] {
		return [...RegistroDePersonajes.personajes.values()];
	}

}

/** Una copia de datos planos (JSON): quien cargó los personajes puede seguir modificando los suyos. */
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
