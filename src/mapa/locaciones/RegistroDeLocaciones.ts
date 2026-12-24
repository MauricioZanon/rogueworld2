import { DatosLocacion, DatosVariante } from '../../datos/esquemas/locaciones';

/**
 * Los tipos de locación de `locaciones.json`, por id y en orden, congelados (spec `specs/archivo/30-locaciones-procedurales.md`, LOCD-3). Los
 * carga `Definiciones.recargar`. No depende de nada más que de los tipos de los datos, para que `Definiciones` lo importe
 * sin ciclos (qué locación tiene cada región está en `locaciones.ts`).
 */
export class RegistroDeLocaciones {

	private static locaciones = new Map<string, DatosLocacion>();
	/** Cambia en cada `cargar`: lo que se calcula de las locaciones se puede cachear con ella. */
	private static versionActual = 0;

	public static cargar(locaciones: DatosLocacion[]): void {
		RegistroDeLocaciones.locaciones = new Map(locaciones.map((locacion) => [locacion.id, congelar(copiar(locacion))]));
		RegistroDeLocaciones.versionActual++;
	}

	/** Lanza `Locación desconocida: <id>` si no existe. */
	public static obtener(id: string): DatosLocacion {
		const locacion = RegistroDeLocaciones.locaciones.get(id);
		if (!locacion) {
			throw new Error(`Locación desconocida: ${ id }`);
		}
		return locacion;
	}

	/** Si es el id de un tipo o el de una variante: `nombreDe` lo conoce. */
	public static existe(id: string): boolean {
		return RegistroDeLocaciones.locaciones.has(id) || !!RegistroDeLocaciones.variante(id);
	}

	/** La variante con ese id, o `undefined` si no es el id de una variante (un tipo, o nada). */
	public static variante(id: string): DatosVariante | undefined {
		return RegistroDeLocaciones.todos().flatMap(({ variantes }) => variantes ?? []).find((variante) => variante.id === id);
	}

	/** El tipo de un id: él mismo, si es un tipo, o el de la variante. Lanza el error de `obtener` si no existe. */
	public static tipoDe(id: string): DatosLocacion {
		if (RegistroDeLocaciones.locaciones.has(id)) return RegistroDeLocaciones.obtener(id);
		const tipo = RegistroDeLocaciones.todos().find(({ variantes }) => variantes?.some((variante) => variante.id === id));
		return tipo ?? RegistroDeLocaciones.obtener(id);
	}

	/** El nombre visible de un tipo o de una variante (VARD-3 de `specs/archivo/47-variantes-de-locaciones.md`). Lanza el mismo error si no existe. */
	public static nombreDe(id: string): string {
		return (RegistroDeLocaciones.variante(id) ?? RegistroDeLocaciones.obtener(id)).nombre;
	}

	/** Todos, en el orden de los datos. */
	public static todos(): DatosLocacion[] {
		return [...RegistroDeLocaciones.locaciones.values()];
	}

	/** Los que van en las regiones de la superficie. */
	public static deLaSuperficie(): DatosLocacion[] {
		return RegistroDeLocaciones.todos().filter(({ subsuelo }) => !subsuelo);
	}

	/** Los que van en las del subsuelo profundo (SUH-3 de `specs/archivo/63-subsuelo-profundo.md`). */
	public static delSubsuelo(): DatosLocacion[] {
		return RegistroDeLocaciones.todos().filter(({ subsuelo }) => subsuelo);
	}

	public static get version(): number {
		return RegistroDeLocaciones.versionActual;
	}

}

/** Una copia de datos planos (JSON): quien cargó las locaciones puede seguir modificando las suyas. */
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
