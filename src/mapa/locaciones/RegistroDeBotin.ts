import { DatosTablaDeBotin } from '../../datos/esquemas/botin';

/**
 * Las tablas de `botin.json`, por id (spec `specs/archivo/57-niveles-del-mundo.md`, BTN-1). Las carga `Definiciones.recargar`. No depende de
 * nada más que de los tipos de los datos, para que `Definiciones` lo importe sin ciclos (sortear es de `botin.ts`).
 */
export class RegistroDeBotin {

	private static tablas = new Map<string, DatosTablaDeBotin>();

	public static cargar(tablas: DatosTablaDeBotin[]): void {
		RegistroDeBotin.tablas = new Map(tablas.map((tabla) => [tabla.id, tabla]));
	}

	/** Lanza `Tabla de botín desconocida: <id>` si no existe. */
	public static obtener(id: string): DatosTablaDeBotin {
		const tabla = RegistroDeBotin.tablas.get(id);
		if (!tabla) {
			throw new Error(`Tabla de botín desconocida: ${ id }`);
		}
		return tabla;
	}

}
