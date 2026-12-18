import { DatosTrasfondo } from '../../datos/esquemas/trasfondos';

/**
 * Los trasfondos de `trasfondos.json`, por id y en orden, congelados (spec `specs/archivo/28-creacion-de-personaje.md`, CRD-5). Los carga
 * `Definiciones.recargar`. No depende de nada más que de los tipos de los datos: así `Definiciones`, `Actor` y el
 * conocimiento de las recetas lo importan sin ciclos (lo que el trasfondo le da a un actor está en `trasfondos.ts`).
 */
export class RegistroDeTrasfondos {

	private static trasfondos = new Map<string, DatosTrasfondo>();

	public static cargar(trasfondos: DatosTrasfondo[]): void {
		RegistroDeTrasfondos.trasfondos = new Map(trasfondos.map((trasfondo) => [trasfondo.id, congelar(copiar(trasfondo))]));
	}

	/** Lanza `Trasfondo desconocido: <id>` si no existe. */
	public static obtener(id: string): DatosTrasfondo {
		const trasfondo = RegistroDeTrasfondos.trasfondos.get(id);
		if (!trasfondo) {
			throw new Error(`Trasfondo desconocido: ${ id }`);
		}
		return trasfondo;
	}

	public static existe(id: string): boolean {
		return RegistroDeTrasfondos.trasfondos.has(id);
	}

	/** Todos, en el orden de los datos (el de la pantalla de creación). */
	public static todos(): DatosTrasfondo[] {
		return [...RegistroDeTrasfondos.trasfondos.values()];
	}

}

/** Una copia de datos planos (JSON): quien cargó los trasfondos puede seguir modificando los suyos. */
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
