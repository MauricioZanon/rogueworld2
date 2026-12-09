import { cargarLista } from './cargarLista';
import { DatosEfecto, esquemaEfecto } from './esquemas/efectos';
import type { ArchivoDeDatos } from './index';

/** El nombre de los archivos de efectos: `efectos.json` o los de la carpeta `efectos/`. */
export const TIPO_EFECTOS = 'efectos';

export type EfectosCargados = {
	efectos: DatosEfecto[],
	/** Los problemas encontrados, con el archivo, el id y el campo, como los de `cargarDefiniciones`. */
	errores: string[],
};

/**
 * Valida los efectos (`esquemaEfecto`): cada uno con su esquema y que los ids no se repitan. No lanza errores: los
 * devuelve para que `cargarDefiniciones` los informe junto a los de las definiciones.
 */
export function cargarEfectos(archivos: ArchivoDeDatos[]): EfectosCargados {
	const { elementos, errores } = cargarLista(archivos, esquemaEfecto, 'efectos');
	return { efectos: elementos, errores };
}
