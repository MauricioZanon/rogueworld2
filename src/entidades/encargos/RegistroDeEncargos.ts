import { DatosEncargo } from '../../datos/esquemas/encargos';

/**
 * Los tipos de encargo de `encargos.json`, por id (spec `specs/archivo/59-encargos.md`, ENG-1). Los carga `Definiciones.recargar`. No depende
 * de nada más que de los tipos de los datos, para que `Definiciones` lo importe sin ciclos.
 */
export class RegistroDeEncargos {

	private static encargos = new Map<string, DatosEncargo>();

	public static cargar(encargos: DatosEncargo[]): void {
		RegistroDeEncargos.encargos = new Map(encargos.map((encargo) => [encargo.id, encargo]));
	}

	public static existe(id: string): boolean {
		return RegistroDeEncargos.encargos.has(id);
	}

	/** Lanza `Encargo desconocido: <id>` si no existe. */
	public static obtener(id: string): DatosEncargo {
		const encargo = RegistroDeEncargos.encargos.get(id);
		if (!encargo) {
			throw new Error(`Encargo desconocido: ${ id }`);
		}
		return encargo;
	}

	/** Todos, en el orden de los datos. */
	public static todos(): DatosEncargo[] {
		return [...RegistroDeEncargos.encargos.values()];
	}

}
