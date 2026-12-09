import { DatosEfecto, esquemaEfecto } from './esquemas/efectos';
import type { ArchivoDeDatos } from './index';

/** El nombre de los archivos de efectos: `efectos.json` o los de la carpeta `efectos/`. */
export const TIPO_EFECTOS = 'efectos';

export type EfectosCargados = {
	efectos: DatosEfecto[],
	/** Los problemas encontrados, con el archivo, el id y el campo, como los de `cargarDefiniciones`. */
	errores: string[],
};

/**
 * Valida los efectos (`esquemaEfecto`): cada uno con su esquema y que los ids no se repitan. No lanza errores: los
 * devuelve para que `cargarDefiniciones` los informe junto a los de las definiciones.
 */
export function cargarEfectos(archivos: ArchivoDeDatos[]): EfectosCargados {
	const errores: string[] = [];
	const efectos: DatosEfecto[] = [];
	const rutasPorId = new Map<string, string[]>();

	archivos.forEach(({ ruta, datos }) => {
		if (!Array.isArray(datos)) {
			errores.push(`${ ruta }: se esperaba un array de efectos`);
			return;
		}
		datos.forEach((crudo, posicion) => {
			const id = (crudo as { id?: unknown })?.id;
			const etiqueta = typeof id === 'string' ? id : `posición ${ posicion }`;
			if (typeof id === 'string') {
				rutasPorId.set(id, [...(rutasPorId.get(id) ?? []), ruta]);
			}
			const resultado = esquemaEfecto.safeParse(crudo);
			if (!resultado.success) {
				resultado.error.issues.forEach((problema) => {
					const campo = problema.path.join('.');
					errores.push(`${ ruta }: ${ etiqueta }: ${ campo ? `${ campo }: ` : '' }${ problema.message }`);
				});
				return;
			}
			efectos.push(resultado.data);
		});
	});

	[...rutasPorId].filter(([, rutas]) => rutas.length > 1).forEach(([id, rutas]) => {
		errores.push(`${ id }: id repetido (en ${ rutas.join(', ') })`);
	});

	return { efectos, errores };
}
