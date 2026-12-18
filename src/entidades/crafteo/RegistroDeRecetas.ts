import { DatosReceta } from '../../datos/esquemas/recetas';

/**
 * Las recetas de `recetas.json` (spec `specs/archivo/21-recetas-y-crafteo.md`, RCD-2), por id y en el orden de los datos, congeladas. Las
 * carga `Definiciones.recargar`. No depende de nada más que de los tipos de los datos: así `Definiciones` lo importa
 * sin ciclos (lo que hace un actor con ellas está en `crafteo.ts`).
 */
export class RegistroDeRecetas {

	private static recetas = new Map<string, DatosReceta>();

	public static cargar(recetas: DatosReceta[]): void {
		RegistroDeRecetas.recetas = new Map(recetas.map((receta) => [receta.id, congelar(copiar(receta))]));
	}

	/** Lanza `Receta desconocida: <id>` si no existe. */
	public static obtener(id: string): DatosReceta {
		const receta = RegistroDeRecetas.recetas.get(id);
		if (!receta) {
			throw new Error(`Receta desconocida: ${ id }`);
		}
		return receta;
	}

	public static existe(id: string): boolean {
		return RegistroDeRecetas.recetas.has(id);
	}

	/** Todas, en el orden de los datos. */
	public static todas(): DatosReceta[] {
		return [...RegistroDeRecetas.recetas.values()];
	}

}

/** Una copia de datos planos (JSON): quien cargó las recetas puede seguir modificando las suyas. */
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
