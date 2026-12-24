import { Tipo } from '../entidades/Tipos';
import { LOCACIONES_DEL_INICIO } from '../mapa/locaciones/locacionesDelInicio';
import { NIVEL_MAXIMO, nivelPorDistancia, nivelPorProfundidad } from '../mapa/nivelDelMundo';
import { cargarLista } from './cargarLista';
import { rutaDelId } from './cargarTraits';
import { Definicion } from './esquemas/definiciones';
import { DatosEncuentro, esAparte, esquemaEncuentro } from './esquemas/encuentros';
import type { DatosBioma } from './esquemas/biomas';
import { DatosLocacion } from './esquemas/locaciones';
import { aceptaNivel } from './esquemas/niveles';
import type { ArchivoDeDatos } from './index';

/** El nombre de los archivos de grupos de enemigos: `encuentros.json` o los de la carpeta `encuentros/`. */
export const TIPO_ENCUENTROS = 'encuentros';

export type EncuentrosCargados = {
	/** En el orden de los archivos. */
	encuentros: DatosEncuentro[],
	/** Los problemas encontrados, con el archivo, el id y el campo, como los de `cargarDefiniciones`. */
	errores: string[],
};

/**
 * Valida los grupos de enemigos (`esquemaEncuentro`, spec `specs/archivo/57-niveles-del-mundo.md`, ENU-1): cada uno con su esquema, que los
 * ids no se repitan y que su facción y sus actores existan. No lanza errores: los devuelve para que `cargarDefiniciones` los informe
 * junto a los de las definiciones. Que alcancen para las locaciones lo valida `nivelesSinGrupo`.
 */
export function cargarEncuentros(
	archivos: ArchivoDeDatos[], { facciones, definiciones }: { facciones: Set<string>, definiciones: Map<string, Definicion> }
): EncuentrosCargados {
	const { elementos, errores } = cargarLista(archivos, esquemaEncuentro, 'grupos de enemigos');
	elementos.forEach(({ id, faccion, jefe, miembros }) => {
		const prefijo = `${ rutaDelId(archivos, id, TIPO_ENCUENTROS) }: ${ id }`;
		const revisar = (campo: string, actor: string): void => {
			if (definiciones.get(actor)?.tipo !== Tipo.ACTOR) errores.push(`${ prefijo }: ${ campo }: no existe el actor: ${ actor }`);
		};
		if (!facciones.has(faccion)) errores.push(`${ prefijo }: faccion: no existe la facción: ${ faccion }`);
		if (jefe !== undefined) revisar('jefe', jefe);
		miembros.forEach((miembro, i) => revisar(`miembros.${ i }.id`, miembro.id));
	});
	return { encuentros: elementos, errores };
}

/**
 * Los niveles en que una locación pide un grupo de una facción que no tiene ninguno (sin contar los de rol `jefe` y `unico`): desde el de su
 * distancia mínima (el 1, si es una de las del inicio), más el de su profundidad si es del subsuelo, hasta `NIVEL_MAXIMO`, porque el nivel del
 * mundo también sube con el tiempo. Lo mismo los `encuentros` de los biomas del subsuelo (SUH-2 de `specs/archivo/63-subsuelo-profundo.md`).
 */
export function nivelesSinGrupo(
	locaciones: readonly DatosLocacion[], encuentros: readonly DatosEncuentro[], biomas: readonly DatosBioma[] = []
): string[] {
	const errores = new Map<string, string>();
	const revisar = (faccion: string, desde: number, quien: string): void => {
		for (let nivel = desde; nivel <= NIVEL_MAXIMO; nivel++) {
			const hay = encuentros.some((grupo) => grupo.faccion === faccion && !esAparte(grupo.rol) && aceptaNivel(grupo.niveles, nivel));
			const clave = `${ faccion } ${ nivel }`;
			if (hay || errores.has(clave)) continue;
			errores.set(clave, `${ TIPO_ENCUENTROS }.json: ${ faccion }: no hay ningún grupo de nivel ${ nivel } (lo pide ${ quien })`);
		}
	};
	biomas.forEach(({ id, profundidad, encuentros: suyos }) => suyos?.facciones.forEach((faccion) => {
		revisar(faccion, 1 + nivelPorProfundidad(profundidad.min), `el bioma ${ id }`);
	}));
	locaciones.forEach((locacion) => {
		const contenidos = [locacion, ...(locacion.variantes ?? [])];
		const pedidas = [locacion.faccion, ...contenidos.flatMap(({ habitantes }) => (habitantes?.extra ?? []).map(({ encuentro }) => encuentro))];
		const delInicio = LOCACIONES_DEL_INICIO.some(({ tipo }) => tipo === locacion.id);
		const desde = delInicio ? 1 : nivelPorDistancia(locacion.distancia?.min ?? 0) + nivelPorProfundidad(locacion.profundidad?.min ?? 0);
		pedidas.forEach((faccion) => {
			if (faccion !== undefined) revisar(faccion, desde, `la locación ${ locacion.id }`);
		});
	});
	return [...errores.values()];
}
