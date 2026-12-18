import { Ranura } from '../entidades/ranuras';
import { Tipo } from '../entidades/Tipos';
import { cargarLista } from './cargarLista';
import { rutaDelId } from './cargarTraits';
import { Definicion, DefinicionItem } from './esquemas/definiciones';
import { DatosTrasfondo, esquemaTrasfondo } from './esquemas/trasfondos';
import type { ArchivoDeDatos } from './index';
import { ranurasDeLosDatos } from './ranurasDeLosDatos';

/** El nombre de los archivos de trasfondos: `trasfondos.json` o los de la carpeta `trasfondos/`. */
export const TIPO_TRASFONDOS = 'trasfondos';

export type TrasfondosCargados = {
	/** En el orden de los archivos: es el orden en que se eligen. */
	trasfondos: DatosTrasfondo[],
	/** Los problemas encontrados, con el archivo, el id y el campo, como los de `cargarDefiniciones`. */
	errores: string[],
};

/** Lo que pueden nombrar los trasfondos: las definiciones válidas (por id), las skills y las recetas. */
export type ReferenciasDeTrasfondos = {
	definiciones: Map<string, Definicion>,
	skills: Set<string>,
	recetas: Set<string>,
};

/**
 * Valida los trasfondos (`esquemaTrasfondo`, spec `specs/archivo/28-creacion-de-personaje.md`, CRD-2): cada uno con su esquema, que los ids
 * no se repitan, que los items sean items (apilables si la cantidad es mayor que 1), que el equipo sea equipable y no
 * comparta ranura y que las skills y las recetas existan. No lanza errores: los devuelve para que `cargarDefiniciones` los
 * informe junto a los de las definiciones.
 */
export function cargarTrasfondos(archivos: ArchivoDeDatos[], referencias: ReferenciasDeTrasfondos): TrasfondosCargados {
	const { elementos, errores } = cargarLista(archivos, esquemaTrasfondo, 'trasfondos');
	elementos.forEach((trasfondo) => {
		const prefijo = `${ rutaDelId(archivos, trasfondo.id, TIPO_TRASFONDOS) }: ${ trasfondo.id }`;
		const item = (campo: string, id: string): DefinicionItem | null => {
			const definicion = referencias.definiciones.get(id);
			if (!definicion) {
				errores.push(`${ prefijo }: ${ campo }: no existe el item: ${ id }`);
				return null;
			}
			if (definicion.tipo !== Tipo.ITEM) {
				errores.push(`${ prefijo }: ${ campo }: ${ id } no es un item`);
				return null;
			}
			return definicion as DefinicionItem;
		};
		(trasfondo.items ?? []).forEach((inicial, i) => {
			const { id, cantidad } = typeof inicial === 'string' ? { id: inicial, cantidad: 1 } : inicial;
			const datos = item(`items.${ i }`, id);
			if (datos && cantidad > 1 && !datos.apilable) {
				errores.push(`${ prefijo }: items.${ i }.cantidad: ${ id } no es apilable: no puede haber más de 1`);
			}
		});
		const ocupadas = new Map<Ranura, string>();
		(trasfondo.equipo ?? []).forEach((id, i) => {
			const datos = item(`equipo.${ i }`, id);
			if (!datos) return;
			const ranuras = ranurasDeLosDatos(datos);
			if (ranuras.length === 0) {
				errores.push(`${ prefijo }: equipo.${ i }: ${ id } no se puede equipar (no tiene armaComp ni armaduraComp)`);
			}
			ranuras.forEach((ranura) => {
				const otro = ocupadas.get(ranura);
				if (otro) {
					errores.push(`${ prefijo }: equipo.${ i }: ${ id } y ${ otro } ocupan la misma ranura (${ ranura })`);
				}
				ocupadas.set(ranura, id);
			});
		});
		Object.keys(trasfondo.skills ?? {}).filter((id) => !referencias.skills.has(id)).forEach((id) => {
			errores.push(`${ prefijo }: skills.${ id }: no existe la skill: ${ id }`);
		});
		(trasfondo.recetas ?? []).forEach((id, i) => {
			if (!referencias.recetas.has(id)) {
				errores.push(`${ prefijo }: recetas.${ i }: no existe la receta: ${ id }`);
			}
		});
	});
	return { trasfondos: elementos, errores };
}
