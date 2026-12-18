import { razaLoPermite, seExcluyen } from '../entidades/traits/reglas';
import { cargarLista } from './cargarLista';
import { rutaDelId } from './cargarTraits';
import { DatosRaza, esquemaRaza } from './esquemas/razas';
import { DatosTrait } from './esquemas/traits';
import type { ArchivoDeDatos } from './index';

/** El nombre de los archivos de razas: `razas.json` o los de la carpeta `razas/`. */
export const TIPO_RAZAS = 'razas';

export type RazasCargadas = {
	/** En el orden de los archivos: es el orden en que se eligen. */
	razas: DatosRaza[],
	/** Los problemas encontrados, con el archivo, el id y el campo, como los de `cargarDefiniciones`. */
	errores: string[],
};

/** Los ids que pueden nombrar las razas: los de las skills, las necesidades y las facciones válidas, y los traits válidos. */
export type ReferenciasDeRazas = {
	skills: Set<string>,
	necesidades: Set<string>,
	facciones: Set<string>,
	traits: DatosTrait[],
};

/**
 * Valida las razas (`esquemaRaza`, spec `specs/archivo/26-razas.md`, RAD-2): cada una con su esquema, que los ids no se repitan y
 * que las skills, las necesidades y las facciones que nombra existan. Sus traits innatos (TRD-3 de `specs/archivo/27-traits.md`) tienen
 * que existir, la raza los tiene que poder tener y no se pueden excluir entre sí. No lanza errores: los devuelve para que
 * `cargarDefiniciones` los informe junto a los de las definiciones.
 */
export function cargarRazas(archivos: ArchivoDeDatos[], referencias: ReferenciasDeRazas): RazasCargadas {
	const { elementos, errores } = cargarLista(archivos, esquemaRaza, 'razas');
	const traits = new Map(referencias.traits.map((trait) => [trait.id, trait]));
	elementos.forEach((raza) => {
		const prefijo = `${ rutaDelId(archivos, raza.id, TIPO_RAZAS) }: ${ raza.id }`;
		const revisar = (campo: 'skills' | 'necesidades' | 'relaciones', existentes: Set<string>, que: string): void => {
			Object.keys(raza[campo] ?? {}).filter((id) => !existentes.has(id)).forEach((id) => {
				errores.push(`${ prefijo }: ${ campo }.${ id }: no existe ${ que }: ${ id }`);
			});
		};
		revisar('skills', referencias.skills, 'la skill');
		revisar('necesidades', referencias.necesidades, 'la necesidad');
		revisar('relaciones', referencias.facciones, 'la facción');
		const innatos: DatosTrait[] = [];
		(raza.traits ?? []).forEach((id) => {
			const trait = traits.get(id);
			if (!trait) {
				errores.push(`${ prefijo }: traits.${ id }: no existe el trait: ${ id }`);
				return;
			}
			if (!razaLoPermite(trait, raza.id)) {
				errores.push(`${ prefijo }: traits.${ id }: la raza no puede tener el trait ${ id } (ver sus razas y excluyeRazas)`);
				return;
			}
			const excluido = innatos.find((otro) => seExcluyen(otro, trait));
			if (excluido) {
				errores.push(`${ prefijo }: traits.${ id }: se excluye con ${ excluido.id }, otro trait innato de la raza`);
				return;
			}
			innatos.push(trait);
		});
	});
	return { razas: elementos, errores };
}
