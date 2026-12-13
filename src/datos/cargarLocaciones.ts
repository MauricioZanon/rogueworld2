import { cargarLista } from './cargarLista';
import { rutaDelId } from './cargarTraits';
import { DatosLocacion, esquemaLocacion } from './esquemas/locaciones';
import type { ArchivoDeDatos } from './index';

/** El nombre de los archivos de locaciones: `locaciones.json` o los de la carpeta `locaciones/`. */
export const TIPO_LOCACIONES = 'locaciones';

export type LocacionesCargadas = {
	/** En el orden de los archivos. */
	locaciones: DatosLocacion[],
	/** Los problemas encontrados, con el archivo, el id y el campo, como los de `cargarDefiniciones`. */
	errores: string[],
};

/**
 * Valida los tipos de locación (`esquemaLocacion`, spec `specs/archivo/locaciones-procedurales.md`, LOCD-2): cada uno con su esquema, que los
 * ids no se repitan y que sus biomas existan. No lanza errores: los devuelve para que `cargarDefiniciones` los informe junto
 * a los de las definiciones.
 */
export function cargarLocaciones(archivos: ArchivoDeDatos[], biomas: Set<string>): LocacionesCargadas {
	const { elementos, errores } = cargarLista(archivos, esquemaLocacion, 'locaciones');
	elementos.forEach((locacion) => {
		const prefijo = `${ rutaDelId(archivos, locacion.id, TIPO_LOCACIONES) }: ${ locacion.id }`;
		(locacion.biomas ?? []).forEach((id, i) => {
			if (!biomas.has(id)) errores.push(`${ prefijo }: biomas.${ i }: no existe el bioma: ${ id }`);
		});
	});
	return { locaciones: elementos, errores };
}
