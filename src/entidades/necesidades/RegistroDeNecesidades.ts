import { DatosNecesidad } from '../../datos/esquemas/necesidades';

/** Las necesidades que usa el código directamente (beber del agua alivia la sed; dormir, el cansancio). Un test verifica que existan. */
export const IDS_NECESIDADES = ['hambre', 'sed', 'cansancio', 'frio', 'calor'] as const;
export type IdNecesidad = typeof IDS_NECESIDADES[number];

/**
 * Las necesidades de `necesidades.json`, por id y en orden, congeladas. Las carga `Definiciones.recargar`. No depende
 * de nada más que de los tipos de los datos: así `Definiciones` lo importa sin ciclos (lo que les pasa a los actores
 * está en `Necesidades`).
 */
export class RegistroDeNecesidades {

	private static necesidades = new Map<string, DatosNecesidad>();

	public static cargar(necesidades: DatosNecesidad[]): void {
		RegistroDeNecesidades.necesidades = new Map(necesidades.map((necesidad) => [necesidad.id, congelar(copiar(necesidad))]));
	}

	/** Lanza `Necesidad desconocida: <id>` si no existe. */
	public static obtener(id: string): DatosNecesidad {
		const necesidad = RegistroDeNecesidades.necesidades.get(id);
		if (!necesidad) {
			throw new Error(`Necesidad desconocida: ${ id }`);
		}
		return necesidad;
	}

	public static existe(id: string): boolean {
		return RegistroDeNecesidades.necesidades.has(id);
	}

	/** Todas, en el orden de los datos. */
	public static todas(): DatosNecesidad[] {
		return [...RegistroDeNecesidades.necesidades.values()];
	}

}

/** Una copia de datos planos (JSON): quien cargó las necesidades puede seguir modificando las suyas. */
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
