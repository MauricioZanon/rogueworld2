import { Tipo } from '../entidades/Tipos';
import { cargarLista } from './cargarLista';
import { rutaDelId } from './cargarTraits';
import { Definicion } from './esquemas/definiciones';
import { DatosEncargo, esquemaEncargo } from './esquemas/encargos';
import type { ArchivoDeDatos } from './index';

/** El nombre de los archivos de encargos: `encargos.json` o los de la carpeta `encargos/`. */
export const TIPO_ENCARGOS = 'encargos';

export type EncargosCargados = {
	/** En el orden de los archivos. */
	encargos: DatosEncargo[],
	/** Los problemas encontrados, con el archivo, el id y el campo, como los de `cargarDefiniciones`. */
	errores: string[],
};

type Referencias = {
	definiciones: Map<string, Definicion>,
	/** Los ids de `facciones.json`. */
	facciones: Set<string>,
	/** Los ids de `botin.json`. */
	tablas: Set<string>,
};

/**
 * Valida los encargos (`esquemaEncargo`, spec `specs/archivo/59-encargos.md`, ENG-1): cada uno con su esquema, que los ids no se repitan y que
 * existan los items que piden (apilables o perecederos: se piden varios), la facción que se caza y la tabla de botín de su recompensa. No lanza errores:
 * los devuelve para que `cargarDefiniciones` los informe junto a los de las definiciones.
 */
export function cargarEncargos(archivos: ArchivoDeDatos[], { definiciones, facciones, tablas }: Referencias): EncargosCargados {
	const { elementos, errores } = cargarLista(archivos, esquemaEncargo, 'encargos');
	elementos.forEach((encargo) => {
		const prefijo = `${ rutaDelId(archivos, encargo.id, TIPO_ENCARGOS) }: ${ encargo.id }`;
		const { botin } = encargo.recompensa;
		if (botin !== undefined && !tablas.has(botin)) errores.push(`${ prefijo }: recompensa.botin: no existe la tabla: ${ botin }`);
		if (encargo.tipo === 'cazar' && !facciones.has(encargo.faccionObjetivo)) {
			errores.push(`${ prefijo }: faccionObjetivo: no existe la facción: ${ encargo.faccionObjetivo }`);
		}
		if (encargo.tipo !== 'traer') return;
		encargo.items.forEach(({ id }, i) => {
			const item = definiciones.get(id);
			if (item?.tipo !== Tipo.ITEM) {
				errores.push(`${ prefijo }: items.${ i }.id: no existe el item: ${ id }`);
			} else if (!item.apilable && item.perecedero === undefined) {
				// Los perecederos que no se apilan (un pescado) se entregan de a uno.
				errores.push(`${ prefijo }: items.${ i }.id: ${ id } no es apilable: no se pueden pedir varios`);
			}
		});
	});
	return { encargos: elementos, errores };
}
