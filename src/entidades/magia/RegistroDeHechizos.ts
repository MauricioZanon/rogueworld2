import { DatosHechizo } from '../../datos/esquemas/hechizos';

/**
 * Los hechizos de `hechizos.json` (spec `specs/archivo/34-mana-y-hechizos.md`, HEZD-4), por id y en el orden de los datos, congelados. Los carga
 * `Definiciones.recargar`. No depende de nada más que de los tipos de los datos: así `Definiciones` lo importa sin ciclos
 * (lo que hace un actor con ellos está en `hechizos.ts`).
 */
export class RegistroDeHechizos {

	private static hechizos = new Map<string, DatosHechizo>();

	public static cargar(hechizos: DatosHechizo[]): void {
		RegistroDeHechizos.hechizos = new Map(hechizos.map((hechizo) => [hechizo.id, congelar(copiar(hechizo))]));
	}

	/** Lanza `Hechizo desconocido: <id>` si no existe. */
	public static obtener(id: string): DatosHechizo {
		const hechizo = RegistroDeHechizos.hechizos.get(id);
		if (!hechizo) {
			throw new Error(`Hechizo desconocido: ${ id }`);
		}
		return hechizo;
	}

	public static existe(id: string): boolean {
		return RegistroDeHechizos.hechizos.has(id);
	}

	/** Todos, en el orden de los datos. */
	public static todos(): DatosHechizo[] {
		return [...RegistroDeHechizos.hechizos.values()];
	}

}

/** Una copia de datos planos (JSON): quien cargó los hechizos puede seguir modificando los suyos. */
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
