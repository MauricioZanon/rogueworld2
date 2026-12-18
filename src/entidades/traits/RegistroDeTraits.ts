import { DatosTrait } from '../../datos/esquemas/traits';

/**
 * Los traits de `traits.json`, por id y en orden, congelados (spec `specs/archivo/27-traits.md`, TRD-4). Los carga `Definiciones.recargar`.
 * No depende de nada más que de los tipos de los datos: así `Definiciones`, `Actor` y `Stats` lo importan sin ciclos (lo
 * que los traits le hacen a un actor está en `traits.ts`).
 */
export class RegistroDeTraits {

	private static traits = new Map<string, DatosTrait>();

	public static cargar(traits: DatosTrait[]): void {
		RegistroDeTraits.traits = new Map(traits.map((trait) => [trait.id, congelar(copiar(trait))]));
	}

	/** Lanza `Trait desconocido: <id>` si no existe. */
	public static obtener(id: string): DatosTrait {
		const trait = RegistroDeTraits.traits.get(id);
		if (!trait) {
			throw new Error(`Trait desconocido: ${ id }`);
		}
		return trait;
	}

	public static existe(id: string): boolean {
		return RegistroDeTraits.traits.has(id);
	}

	/** Todos, en el orden de los datos (el de la ventana de partida nueva). */
	public static todos(): DatosTrait[] {
		return [...RegistroDeTraits.traits.values()];
	}

}

/** Una copia de datos planos (JSON): quien cargó los traits puede seguir modificando los suyos. */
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
