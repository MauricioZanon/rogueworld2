import type { DatosRecoleccion } from './esquemas/componentes';
import type { Definicion } from './esquemas/definiciones';

/** Los recursos de una definición de los datos, que en el JSON son uno o una lista (AGR-1 de `specs/archivo/55-agricultura-y-conservacion.md`). */
export function recoleccionesDe(definicion: Definicion): DatosRecoleccion[] {
	if (!('recoleccion' in definicion) || !definicion.recoleccion) return [];
	return Array.isArray(definicion.recoleccion) ? definicion.recoleccion : [definicion.recoleccion];
}
