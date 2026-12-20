import type { DatosCuerpo } from '../datos/esquemas/cuerpos';

/** El cuerpo con el que se valida `armaduraComp.cubre`: el que lleva armaduras. */
export const CUERPO_HUMANOIDE = 'humanoid';
/** Las dos partes que tiene todo cuerpo con partes, las dos vitales: el código las nombra (el dolor de la cabeza, el torso de los tests). */
export const PARTE_CABEZA = 'head';
export const PARTE_TORSO = 'torso';

/**
 * Los cuerpos de `cuerpos.json`, por id, congelados (spec `specs/archivo/50-partes-del-cuerpo.md`, PCD-1). Los carga `Definiciones.recargar`. No
 * depende de nada más que de los tipos de los datos: así `Definiciones` y `Stats` lo importan sin ciclos (ver `partes.ts` y `cuerpo.ts`).
 */
export class RegistroDeCuerpos {

	private static cuerpos = new Map<string, DatosCuerpo>();

	public static cargar(cuerpos: DatosCuerpo[]): void {
		RegistroDeCuerpos.cuerpos = new Map(cuerpos.map((cuerpo) => [cuerpo.id, congelar(JSON.parse(JSON.stringify(cuerpo)) as DatosCuerpo)]));
	}

	/** El cuerpo con ese id, o `undefined` si no hay ninguno (un repositorio de prueba sin cuerpos, un actor sin `cuerpo`). */
	public static buscar(id: string | undefined): DatosCuerpo | undefined {
		return id === undefined ? undefined : RegistroDeCuerpos.cuerpos.get(id);
	}

	/** Todos, en el orden de los datos. */
	public static todos(): DatosCuerpo[] {
		return [...RegistroDeCuerpos.cuerpos.values()];
	}

}

function congelar<T>(valor: T): T {
	if (valor && typeof valor === 'object') {
		Object.values(valor).forEach(congelar);
		Object.freeze(valor);
	}
	return valor;
}
