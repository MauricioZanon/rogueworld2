import { Tipo } from '../entidades/Tipos';
import { LOCACIONES_DEL_INICIO } from '../mapa/locaciones/locacionesDelInicio';
import { NIVEL_MAXIMO, nivelPorDistancia } from '../mapa/nivelDelMundo';
import { cargarLista } from './cargarLista';
import { rutaDelId } from './cargarTraits';
import { Definicion } from './esquemas/definiciones';
import { DatosEncuentro, esAparte, esquemaEncuentro } from './esquemas/encuentros';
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
 * distancia mínima (el 1, si es una de las del inicio) hasta `NIVEL_MAXIMO`, porque el nivel del mundo también sube con el tiempo.
 */
export function nivelesSinGrupo(locaciones: readonly DatosLocacion[], encuentros: readonly DatosEncuentro[]): string[] {
	const errores = new Map<string, string>();
	locaciones.forEach((locacion) => {
		const contenidos = [locacion, ...(locacion.variantes ?? [])];
		const pedidas = [locacion.faccion, ...contenidos.flatMap(({ habitantes }) => (habitantes?.extra ?? []).map(({ encuentro }) => encuentro))];
		const delInicio = LOCACIONES_DEL_INICIO.some(({ tipo }) => tipo === locacion.id);
		const desde = delInicio ? 1 : nivelPorDistancia(locacion.distancia?.min ?? 0);
		pedidas.forEach((faccion) => {
			if (faccion === undefined) return;
			for (let nivel = desde; nivel <= NIVEL_MAXIMO; nivel++) {
				const hay = encuentros.some((grupo) => grupo.faccion === faccion && !esAparte(grupo.rol) && aceptaNivel(grupo.niveles, nivel));
				const clave = `${ faccion } ${ nivel }`;
				if (hay || errores.has(clave)) continue;
				errores.set(clave, `${ TIPO_ENCUENTROS }.json: ${ faccion }: no hay ningún grupo de nivel ${ nivel } (lo pide la locación ${ locacion.id })`);
			}
		});
	});
	return [...errores.values()];
}
