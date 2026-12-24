import { DatosBioma } from '../../datos/esquemas/biomas';

/**
 * Los biomas de `biomas.json`, por id y en orden (la prioridad), congelados (spec `specs/archivo/29-biomas.md`, BIOD-3). Los carga
 * `Definiciones.recargar`. No depende de nada más que de los tipos de los datos, para que `Definiciones` lo importe sin
 * ciclos (qué bioma tiene cada lugar está en `biomas.ts`).
 */
export class RegistroDeBiomas {

	private static biomas = new Map<string, DatosBioma>();
	private static deLaSuperficie: DatosBioma[] = [];
	private static deBajoTierra: DatosBioma[] = [];
	/** Cambia en cada `cargar`: lo que se calcula de los biomas se puede cachear con ella. */
	private static versionActual = 0;

	public static cargar(biomas: DatosBioma[]): void {
		RegistroDeBiomas.biomas = new Map(biomas.map((bioma) => [bioma.id, congelar(copiar(bioma))]));
		const todos = [...RegistroDeBiomas.biomas.values()];
		RegistroDeBiomas.deLaSuperficie = todos.filter(({ subsuelo }) => !subsuelo);
		RegistroDeBiomas.deBajoTierra = todos.filter(({ subsuelo }) => subsuelo);
		RegistroDeBiomas.versionActual++;
	}

	/** Lanza `Bioma desconocido: <id>` si no existe. */
	public static obtener(id: string): DatosBioma {
		const bioma = RegistroDeBiomas.biomas.get(id);
		if (!bioma) {
			throw new Error(`Bioma desconocido: ${ id }`);
		}
		return bioma;
	}

	public static existe(id: string): boolean {
		return RegistroDeBiomas.biomas.has(id);
	}

	/** Los de la superficie, en el orden de los datos: la prioridad. */
	public static todos(): readonly DatosBioma[] {
		return RegistroDeBiomas.deLaSuperficie;
	}

	/** Los del subsuelo (SUB-1 de `specs/archivo/63-subsuelo-profundo.md`), también en orden de prioridad. */
	public static delSubsuelo(): readonly DatosBioma[] {
		return RegistroDeBiomas.deBajoTierra;
	}

	public static get version(): number {
		return RegistroDeBiomas.versionActual;
	}

}

/** Una copia de datos planos (JSON): quien cargó los biomas puede seguir modificando los suyos. */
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
