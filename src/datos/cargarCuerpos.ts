import { cargarLista } from './cargarLista';
import { DatosCuerpo, esquemaCuerpo } from './esquemas/cuerpos';
import type { ArchivoDeDatos } from './index';

/** El nombre de los archivos de cuerpos: `cuerpos.json` o los de la carpeta `cuerpos/`. */
export const TIPO_CUERPOS = 'cuerpos';

export type CuerposCargados = {
	cuerpos: DatosCuerpo[],
	/** Los problemas encontrados, con el archivo, el id y el campo, como los de `cargarDefiniciones`. */
	errores: string[],
};

/**
 * Valida los cuerpos (`esquemaCuerpo`, spec `specs/archivo/50-partes-del-cuerpo.md`, PCD-1): cada uno con su esquema y que los ids no se
 * repitan. No lanza errores: los devuelve para que `cargarDefiniciones` los informe junto a los de las definiciones.
 */
export function cargarCuerpos(archivos: ArchivoDeDatos[]): CuerposCargados {
	const { elementos, errores } = cargarLista(archivos, esquemaCuerpo, 'cuerpos');
	return { cuerpos: elementos, errores };
}
