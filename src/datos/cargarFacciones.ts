import { DatosFaccion, esquemaFaccion } from './esquemas/facciones';
import type { ArchivoDeDatos } from './index';

/** El nombre de los archivos de facciones: `facciones.json` o los de la carpeta `facciones/`. */
export const TIPO_FACCIONES = 'facciones';

export type FaccionesCargadas = {
	facciones: DatosFaccion[],
	/** Los problemas encontrados, con el archivo, el id y el campo, como los de `cargarDefiniciones`. */
	errores: string[],
};

/**
 * Valida las facciones (`esquemaFaccion`): cada una con su esquema, que los ids no se repitan y, en una segunda
 * pasada, que sus `relaciones` nombren facciones existentes. No lanza errores: los devuelve para que
 * `cargarDefiniciones` los informe junto a los de las definiciones.
 */
export function cargarFacciones(archivos: ArchivoDeDatos[]): FaccionesCargadas {
	const errores: string[] = [];
	const validas: { faccion: DatosFaccion, ruta: string }[] = [];
	const rutasPorId = new Map<string, string[]>();

	archivos.forEach(({ ruta, datos }) => {
		if (!Array.isArray(datos)) {
			errores.push(`${ ruta }: se esperaba un array de facciones`);
			return;
		}
		datos.forEach((crudo, posicion) => {
			const id = (crudo as { id?: unknown })?.id;
			const etiqueta = typeof id === 'string' ? id : `posición ${ posicion }`;
			if (typeof id === 'string') {
				rutasPorId.set(id, [...(rutasPorId.get(id) ?? []), ruta]);
			}
			const resultado = esquemaFaccion.safeParse(crudo);
			if (!resultado.success) {
				resultado.error.issues.forEach((problema) => {
					const campo = problema.path.join('.');
					errores.push(`${ ruta }: ${ etiqueta }: ${ campo ? `${ campo }: ` : '' }${ problema.message }`);
				});
				return;
			}
			validas.push({ faccion: resultado.data, ruta });
		});
	});

	[...rutasPorId].filter(([, rutas]) => rutas.length > 1).forEach(([id, rutas]) => {
		errores.push(`${ id }: id repetido (en ${ rutas.join(', ') })`);
	});
	validas.forEach(({ faccion, ruta }) => {
		Object.keys(faccion.relaciones ?? {}).filter((otra) => !rutasPorId.has(otra)).forEach((otra) => {
			errores.push(`${ ruta }: ${ faccion.id }: relaciones: no es una facción existente: ${ otra }`);
		});
	});

	return { facciones: validas.map(({ faccion }) => faccion), errores };
}
