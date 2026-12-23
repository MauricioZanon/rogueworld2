import { aceptaNivel } from '../src/datos/esquemas/niveles';
import { RegistroDeBotin } from '../src/mapa/locaciones/RegistroDeBotin';

/** Los ids de los items que pueden salir de una tabla de `botin.json` en ese nivel, también los de las tablas que nombra. */
export function idsDeLaTabla(tabla: string, nivel: number): string[] {
	return [...new Set(RegistroDeBotin.obtener(tabla).entradas
		.filter(({ niveles }) => aceptaNivel(niveles, nivel))
		.flatMap((entrada) => (entrada.tabla === undefined ? [entrada.id] : idsDeLaTabla(entrada.tabla, nivel))))];
}
