import { DatosEncuentro } from '../../datos/esquemas/encuentros';

/**
 * Los grupos de enemigos de `encuentros.json`, en orden (spec `specs/archivo/57-niveles-del-mundo.md`, ENU-1). Los carga
 * `Definiciones.recargar`. No depende de nada más que de los tipos de los datos, para que `Definiciones` lo importe sin ciclos (elegir uno
 * es de `encuentros.ts`).
 */
export class RegistroDeEncuentros {

	private static encuentros: readonly DatosEncuentro[] = [];

	public static cargar(encuentros: DatosEncuentro[]): void {
		RegistroDeEncuentros.encuentros = [...encuentros];
	}

	/** Todos, en el orden de los datos. */
	public static todos(): readonly DatosEncuentro[] {
		return RegistroDeEncuentros.encuentros;
	}

}
