import { cargarLista } from './cargarLista';
import { DatosEfecto } from './esquemas/efectos';
import { DatosNecesidad, esquemaNecesidad } from './esquemas/necesidades';
import type { ArchivoDeDatos } from './index';

/** El nombre de los archivos de necesidades: `necesidades.json` o los de la carpeta `necesidades/`. */
export const TIPO_NECESIDADES = 'necesidades';

export type NecesidadesCargadas = {
	/** En el orden de los archivos: es el orden en que se muestran. */
	necesidades: DatosNecesidad[],
	/** Los problemas encontrados, con el archivo, el id y el campo, como los de `cargarDefiniciones`. */
	errores: string[],
};

/**
 * Valida las necesidades (`esquemaNecesidad`, spec `specs/archivo/15-necesidades.md`): cada una con su esquema, que los ids no se
 * repitan y que el efecto de cada umbral exista y sea permanente (lo quita la necesidad, no el reloj). No lanza errores:
 * los devuelve para que `cargarDefiniciones` los informe junto a los de las definiciones.
 */
export function cargarNecesidades(archivos: ArchivoDeDatos[], efectos: DatosEfecto[]): NecesidadesCargadas {
	const { elementos, errores } = cargarLista(archivos, esquemaNecesidad, 'necesidades');
	const porId = new Map(efectos.map((efecto) => [efecto.id, efecto]));
	const rutaDe = (id: string): string => archivos.find(({ datos }) => Array.isArray(datos)
		&& datos.some((dato) => (dato as { id?: unknown })?.id === id))?.ruta ?? `${ TIPO_NECESIDADES }.json`;
	elementos.forEach((necesidad) => {
		necesidad.umbrales.forEach(({ efecto }, i) => {
			const campo = `${ rutaDe(necesidad.id) }: ${ necesidad.id }: umbrales.${ i }.efecto`;
			const datos = porId.get(efecto);
			if (!datos) {
				errores.push(`${ campo }: no existe el efecto: ${ efecto }`);
			} else if (datos.duracion !== undefined) {
				errores.push(`${ campo }: ${ efecto } tiene duracion: el efecto de un umbral tiene que ser permanente`);
			}
		});
	});
	return { necesidades: elementos, errores };
}
