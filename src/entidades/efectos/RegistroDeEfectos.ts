import { DatosEfecto } from '../../datos/esquemas/efectos';

/**
 * Los efectos de `efectos.json`, por id, congelados. Los carga `Definiciones.recargar`. No depende de nada más que de
 * los tipos de los datos: así `Definiciones` lo importa sin ciclos (las operaciones sobre los actores, que necesitan el
 * mapa y la cola de turnos, están en `Efectos`).
 */
export class RegistroDeEfectos {

	private static efectos = new Map<string, DatosEfecto>();

	public static cargar(efectos: DatosEfecto[]): void {
		RegistroDeEfectos.efectos = new Map(efectos.map((efecto) => [efecto.id, congelar(copiar(efecto))]));
	}

	/** Lanza `Efecto desconocido: <id>` si no existe. */
	public static obtener(id: string): DatosEfecto {
		const efecto = RegistroDeEfectos.efectos.get(id);
		if (!efecto) {
			throw new Error(`Efecto desconocido: ${ id }`);
		}
		return efecto;
	}

	/** Si hay un efecto con ese id. */
	public static existe(id: string): boolean {
		return RegistroDeEfectos.efectos.has(id);
	}

	/** Todos los efectos, en el orden de los datos (el menú de debug los lista). */
	public static todos(): DatosEfecto[] {
		return [...RegistroDeEfectos.efectos.values()];
	}

}

/** Una copia de datos planos (JSON): quien cargó los efectos puede seguir modificando los suyos. */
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

/**
 * Los efectos que el código usa por su id (un test verifica que existan): el de comer algo podrido (POD-4 de
 * `specs/archivo/19-heridas-y-enfermedades.md`), el de una parte fracturada sin entablillar y el de una tratada (PCE-3 y CUR-2 de
 * `specs/archivo/50-partes-del-cuerpo.md`), el de beber agua sucia (HRV-2 de `specs/archivo/55-agricultura-y-conservacion.md`) y el de asustarse
 * (CRR-6 de `specs/archivo/61-criaturas.md`).
 */
export const IDS_EFECTOS = Object.freeze({
	intoxicacion: 'sick',
	fractura: 'fractured',
	aguaSucia: 'stomach_sick',
	tratada: 'tended',
	susto: 'frightened',
} as const);
