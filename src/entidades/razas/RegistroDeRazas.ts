import { DatosRaza } from '../../datos/esquemas/razas';

/**
 * Las razas de `razas.json`, por id y en orden, congeladas (spec `specs/archivo/26-razas.md`, RAD-3). Las carga `Definiciones.recargar`.
 * No depende de nada más que de los tipos de los datos: así `Definiciones`, `Stats` y `Facciones` lo importan sin
 * ciclos (lo que la raza le hace a un actor está en `razas.ts`).
 */
export class RegistroDeRazas {

	private static razas = new Map<string, DatosRaza>();

	public static cargar(razas: DatosRaza[]): void {
		RegistroDeRazas.razas = new Map(razas.map((raza) => [raza.id, congelar(copiar(raza))]));
	}

	/** Lanza `Raza desconocida: <id>` si no existe. */
	public static obtener(id: string): DatosRaza {
		const raza = RegistroDeRazas.razas.get(id);
		if (!raza) {
			throw new Error(`Raza desconocida: ${ id }`);
		}
		return raza;
	}

	public static existe(id: string): boolean {
		return RegistroDeRazas.razas.has(id);
	}

	/** Todas, en el orden de los datos (el de la ventana de partida nueva). */
	public static todas(): DatosRaza[] {
		return [...RegistroDeRazas.razas.values()];
	}

}

/** Una copia de datos planos (JSON): quien cargó las razas puede seguir modificando las suyas. */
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
