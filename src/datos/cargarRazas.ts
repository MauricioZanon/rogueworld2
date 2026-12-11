import { cargarLista } from './cargarLista';
import { DatosRaza, esquemaRaza } from './esquemas/razas';
import type { ArchivoDeDatos } from './index';

/** El nombre de los archivos de razas: `razas.json` o los de la carpeta `razas/`. */
export const TIPO_RAZAS = 'razas';

export type RazasCargadas = {
	/** En el orden de los archivos: es el orden en que se eligen. */
	razas: DatosRaza[],
	/** Los problemas encontrados, con el archivo, el id y el campo, como los de `cargarDefiniciones`. */
	errores: string[],
};

/** Los ids que pueden nombrar las razas: los de las skills, las necesidades y las facciones válidas. */
export type ReferenciasDeRazas = {
	skills: Set<string>,
	necesidades: Set<string>,
	facciones: Set<string>,
};

/**
 * Valida las razas (`esquemaRaza`, spec `specs/archivo/razas.md`, RAD-2): cada una con su esquema, que los ids no se repitan y
 * que las skills, las necesidades y las facciones que nombra existan. No lanza errores: los devuelve para que
 * `cargarDefiniciones` los informe junto a los de las definiciones.
 */
export function cargarRazas(archivos: ArchivoDeDatos[], referencias: ReferenciasDeRazas): RazasCargadas {
	const { elementos, errores } = cargarLista(archivos, esquemaRaza, 'razas');
	const rutaDe = (id: string): string => archivos.find(({ datos }) => Array.isArray(datos)
		&& datos.some((dato) => (dato as { id?: unknown })?.id === id))?.ruta ?? `${ TIPO_RAZAS }.json`;
	elementos.forEach((raza) => {
		const revisar = (campo: 'skills' | 'necesidades' | 'relaciones', existentes: Set<string>, que: string): void => {
			Object.keys(raza[campo] ?? {}).filter((id) => !existentes.has(id)).forEach((id) => {
				errores.push(`${ rutaDe(raza.id) }: ${ raza.id }: ${ campo }.${ id }: no existe ${ que }: ${ id }`);
			});
		};
		revisar('skills', referencias.skills, 'la skill');
		revisar('necesidades', referencias.necesidades, 'la necesidad');
		revisar('relaciones', referencias.facciones, 'la facción');
	});
	return { razas: elementos, errores };
}
