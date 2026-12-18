import { cargarLista } from './cargarLista';
import { DatosRaza } from './esquemas/razas';
import { DatosTrait, esquemaTrait } from './esquemas/traits';
import type { ArchivoDeDatos } from './index';

/** El nombre de los archivos de traits: `traits.json` o los de la carpeta `traits/`. */
export const TIPO_TRAITS = 'traits';

export type TraitsCargados = {
	/** En el orden de los archivos: es el orden en que se eligen. */
	traits: DatosTrait[],
	/** Los problemas encontrados, con el archivo, el id y el campo, como los de `cargarDefiniciones`. */
	errores: string[],
};

/** La ruta del archivo en que está el elemento con ese id (para los errores), o la del archivo principal. */
export function rutaDelId(archivos: ArchivoDeDatos[], id: string, tipo: string): string {
	return archivos.find(({ datos }) => Array.isArray(datos) && datos.some((dato) => (dato as { id?: unknown })?.id === id))?.ruta ?? `${ tipo }.json`;
}

/**
 * Valida los traits (`esquemaTrait`, spec `specs/archivo/27-traits.md`, TRD-3): cada uno con su esquema, que los ids no se repitan y que
 * las necesidades y los traits de `excluye` existan (y no sea el propio). Las razas que nombran las valida
 * `razasInvalidasDeLosTraits`, después de cargar las razas (que a su vez nombran traits). No lanza errores: los devuelve
 * para que `cargarDefiniciones` los informe junto a los de las definiciones.
 */
export function cargarTraits(archivos: ArchivoDeDatos[], referencias: { necesidades: Set<string> }): TraitsCargados {
	const { elementos, errores } = cargarLista(archivos, esquemaTrait, 'traits');
	const ids = new Set(elementos.map(({ id }) => id));
	elementos.forEach((trait) => {
		const prefijo = `${ rutaDelId(archivos, trait.id, TIPO_TRAITS) }: ${ trait.id }`;
		Object.keys(trait.necesidades ?? {}).filter((id) => !referencias.necesidades.has(id)).forEach((id) => {
			errores.push(`${ prefijo }: necesidades.${ id }: no existe la necesidad: ${ id }`);
		});
		(trait.excluye ?? []).forEach((id) => {
			if (id === trait.id) {
				errores.push(`${ prefijo }: excluye.${ id }: un trait no se puede excluir a sí mismo`);
			} else if (!ids.has(id)) {
				errores.push(`${ prefijo }: excluye.${ id }: no existe el trait: ${ id }`);
			}
		});
	});
	return { traits: elementos, errores };
}

/** Que las razas de `razas` y `excluyeRazas` de cada trait existan (TRD-3). */
export function razasInvalidasDeLosTraits(archivos: ArchivoDeDatos[], traits: DatosTrait[], razas: DatosRaza[]): string[] {
	const ids = new Set(razas.map(({ id }) => id));
	return traits.flatMap((trait) => (['razas', 'excluyeRazas'] as const).flatMap((campo) => (trait[campo] ?? [])
		.filter((id) => !ids.has(id))
		.map((id) => `${ rutaDelId(archivos, trait.id, TIPO_TRAITS) }: ${ trait.id }: ${ campo }.${ id }: no existe la raza: ${ id }`)));
}
