import { Tipo } from '../entidades/Tipos';
import { FABRICAS_CON_VARIANTES } from '../mapa/locaciones/nombresDeFabricas';
import { cargarLista } from './cargarLista';
import { rutaDelId } from './cargarTraits';
import { Definicion } from './esquemas/definiciones';
import { DatosContenido, DatosLocacion, esquemaLocacion } from './esquemas/locaciones';
import type { ArchivoDeDatos } from './index';
import { recoleccionesDe } from './recoleccionesDe';

/** El nombre de los archivos de locaciones: `locaciones.json` o los de la carpeta `locaciones/`. */
export const TIPO_LOCACIONES = 'locaciones';

export type LocacionesCargadas = {
	/** En el orden de los archivos. */
	locaciones: DatosLocacion[],
	/** Los problemas encontrados, con el archivo, el id y el campo, como los de `cargarDefiniciones`. */
	errores: string[],
};

/** Lo que nombran las locaciones. */
export type ReferenciasDeLocaciones = {
	biomas: Set<string>,
	definiciones: Map<string, Definicion>,
	facciones: Set<string>,
	/** Los ids de las tablas de `botin.json`. */
	tablas: Set<string>,
};

/**
 * Valida los tipos de locación (`esquemaLocacion`, spec `specs/archivo/30-locaciones-procedurales.md`, LOCD-2): cada uno con su esquema, que los
 * ids no se repitan y que sus biomas existan. Y sus variantes (spec `specs/archivo/47-variantes-de-locaciones.md`, VARD-2): que la fábrica las
 * admita, que sus ids no se repitan (ni con los tipos) y que lo que nombran exista y sirva. También la `faccion` y la tabla de `botin` (spec
 * `specs/archivo/57-niveles-del-mundo.md`, NVF-4). No lanza errores: los devuelve para
 * que `cargarDefiniciones` los informe junto a los de las definiciones.
 */
export function cargarLocaciones(archivos: ArchivoDeDatos[], referencias: ReferenciasDeLocaciones): LocacionesCargadas {
	const { biomas, facciones, tablas } = referencias;
	const { elementos, errores: erroresDeLaLista } = cargarLista(archivos, esquemaLocacion, 'locaciones');
	const errores = erroresDeLaLista.map((error) => nombrarLaVariante(error, archivos));
	elementos.forEach((locacion) => {
		const prefijo = `${ rutaDelId(archivos, locacion.id, TIPO_LOCACIONES) }: ${ locacion.id }`;
		(locacion.biomas ?? []).forEach((id, i) => {
			if (!biomas.has(id)) errores.push(`${ prefijo }: biomas.${ i }: no existe el bioma: ${ id }`);
		});
		if (locacion.debajoDe !== undefined && !elementos.some(({ id, subsuelo }) => id === locacion.debajoDe && !subsuelo)) {
			errores.push(`${ prefijo }: debajoDe: no existe la locación de la superficie: ${ locacion.debajoDe }`);
		}
		if (locacion.faccion !== undefined && !facciones.has(locacion.faccion)) errores.push(`${ prefijo }: faccion: no existe la facción: ${ locacion.faccion }`);
		if (locacion.botin !== undefined && !tablas.has(locacion.botin)) errores.push(`${ prefijo }: botin: no existe la tabla: ${ locacion.botin }`);
		if (!FABRICAS_CON_VARIANTES.includes(locacion.fabrica)) {
			(['cambios', 'habitantes', 'variantes'] as const).filter((campo) => locacion[campo] !== undefined).forEach((campo) => {
				errores.push(`${ prefijo }: ${ campo }: la fábrica ${ locacion.fabrica } no admite variantes (las admiten ${ FABRICAS_CON_VARIANTES.join(', ') })`);
			});
		}
		errores.push(...contenidoInvalido(locacion, referencias).map((problema) => `${ prefijo }: ${ problema }`));
		(locacion.variantes ?? []).forEach((variante) => {
			errores.push(...contenidoInvalido(variante, referencias).map((problema) => `${ prefijo }: ${ variante.id }: ${ problema }`));
		});
	});
	errores.push(...idsDeVariantesRepetidos(archivos, elementos));
	return { locaciones: elementos, errores };
}

/** Los problemas de las referencias de los cambios y los habitantes, cada uno con su campo. */
function contenidoInvalido({ cambios, habitantes }: DatosContenido, { definiciones, facciones }: ReferenciasDeLocaciones): string[] {
	const errores: string[] = [];
	(cambios ?? []).forEach((cambio, i) => {
		const campo = `cambios.${ i }`;
		if (cambio.tipo === 'cortar') {
			const terreno = definiciones.get(cambio.terreno);
			if (terreno?.tipo !== Tipo.TERRENO) {
				errores.push(`${ campo }.terreno: no existe el terreno: ${ cambio.terreno }`);
			} else if (!terreno.flags?.includes('INTRANSITABLE')) {
				errores.push(`${ campo }.terreno: ${ cambio.terreno } no corta el paso (tiene que ser INTRANSITABLE)`);
			} else if (!recoleccionesDe(terreno)[0]?.queda) {
				errores.push(`${ campo }.terreno: ${ cambio.terreno } no se puede despejar (tiene que tener recoleccion con queda)`);
			}
		}
		if (cambio.tipo === 'esparcir') {
			const feature = definiciones.get(cambio.feature);
			if (feature?.tipo !== Tipo.FEATURE) {
				errores.push(`${ campo }.feature: no existe la feature: ${ cambio.feature }`);
			} else if (cambio.items && !feature.contenedor) {
				errores.push(`${ campo }.items: ${ cambio.feature } no es un contenedor: no tiene nada adentro`);
			}
			(cambio.items ?? []).forEach(({ id, cantidad }, j) => {
				const item = definiciones.get(id);
				if (item?.tipo !== Tipo.ITEM) {
					errores.push(`${ campo }.items.${ j }.id: no existe el item: ${ id }`);
				} else if (cantidad > 1 && !item.apilable) {
					errores.push(`${ campo }.items.${ j }.cantidad: ${ id } no es apilable`);
				}
			});
		}
	});
	(habitantes?.extra ?? []).forEach(({ id, encuentro }, i) => {
		if (encuentro !== undefined) {
			if (!facciones.has(encuentro)) errores.push(`habitantes.extra.${ i }.encuentro: no existe la facción: ${ encuentro }`);
			return;
		}
		if (definiciones.get(id)?.tipo !== Tipo.ACTOR) errores.push(`habitantes.extra.${ i }.id: no existe el actor: ${ id }`);
	});
	return errores;
}

/** Un id de variante no puede ser el de otra (del mismo tipo o de otro) ni el de un tipo: identifica a la locación construida. */
function idsDeVariantesRepetidos(archivos: ArchivoDeDatos[], locaciones: DatosLocacion[]): string[] {
	const errores: string[] = [];
	const tipos = new Set(locaciones.map(({ id }) => id));
	const usados = new Map<string, string>();
	locaciones.forEach((locacion) => (locacion.variantes ?? []).forEach(({ id }) => {
		const prefijo = `${ rutaDelId(archivos, locacion.id, TIPO_LOCACIONES) }: ${ locacion.id }: ${ id }: id repetido`;
		if (tipos.has(id)) errores.push(`${ prefijo } (es el de un tipo de locación)`);
		else if (usados.has(id)) errores.push(`${ prefijo } (también es una variante de ${ usados.get(id) })`);
		usados.set(id, locacion.id);
	}));
	return errores;
}

/** Un error del esquema en una variante la nombra por su lugar (`cave: variantes.2.peso: ...`): pasa a nombrarla por su id. */
function nombrarLaVariante(error: string, archivos: ArchivoDeDatos[]): string {
	const partes = /^(.*?): (.*?): variantes\.(\d+)\.(.*)$/s.exec(error);
	if (!partes) return error;
	const [, ruta, id, lugar, resto] = partes;
	const datos = archivos.find((archivo) => archivo.ruta === ruta)?.datos;
	const locacion = (Array.isArray(datos) ? datos : []).find((crudo) => (crudo as { id?: unknown })?.id === id) as { variantes?: { id?: unknown }[] };
	const variante = locacion?.variantes?.[Number(lugar)]?.id;
	return typeof variante === 'string' ? `${ ruta }: ${ id }: ${ variante }: ${ resto }` : error;
}
