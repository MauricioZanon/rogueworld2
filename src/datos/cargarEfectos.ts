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
 * Valida los efectos (`esquemaEfecto`): cada uno con su esquema, que los ids no se repitan y que el `alVencer` de cada
 * uno sea un efecto (HERD-1 de `specs/archivo/19-heridas-y-enfermedades.md`). No lanza errores: los
 * devuelve para que `cargarDefiniciones` los informe junto a los de las definiciones.
 */
export function cargarEfectos(archivos: ArchivoDeDatos[]): EfectosCargados {
	const { elementos, errores } = cargarLista(archivos, esquemaEfecto, 'efectos');
	const ids = new Set(elementos.map(({ id }) => id));
	const rutaDe = (id: string): string => archivos.find(({ datos }) => Array.isArray(datos)
		&& datos.some((dato) => (dato as { id?: unknown })?.id === id))?.ruta ?? `${ TIPO_EFECTOS }.json`;
	elementos.filter(({ alVencer }) => alVencer !== undefined && !ids.has(alVencer)).forEach(({ id, alVencer }) => {
		errores.push(`${ rutaDe(id) }: ${ id }: alVencer: no existe el efecto: ${ alVencer }`);
	});
	return { efectos: elementos, errores };
}
