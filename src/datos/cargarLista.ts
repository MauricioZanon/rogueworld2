import { z } from './esquemas/zod';
import type { ArchivoDeDatos } from './index';

export type ListaCargada<T> = {
	elementos: T[],
	/** Los problemas encontrados, con el archivo, el id y el campo, como los de `cargarDefiniciones`. */
	errores: string[],
};

type Problema = Pick<z.core.$ZodIssue, 'path' | 'message'>;

/**
 * El problema de un campo que puede ser de varias formas (la temperatura de un bioma, un número o la de cada estación) no dice qué está mal: si el valor
 * es de una de ellas y lo que falla está adentro, los problemas de esa.
 */
function desarmarUnion(problema: z.core.$ZodIssue): Problema[] {
	if (problema.code !== 'invalid_union') return [problema];
	const formas: Problema[][] = problema.errors;
	const suya = formas.find((problemas) => problemas.length > 0 && problemas.every(({ path }) => path.length > 0));
	return suya ? suya.map(({ path, message }) => ({ path: [...problema.path, ...path], message })) : [problema];
}

/**
 * Valida una lista de datos con id que no son definiciones (los efectos, las skills): cada elemento con su esquema y
 * que los ids no se repitan entre todos los archivos. No lanza errores: los devuelve para que `cargarDefiniciones` los
 * informe junto a los de las definiciones. `que` nombra los elementos en los errores (`se esperaba un array de skills`).
 */
export function cargarLista<T>(archivos: ArchivoDeDatos[], esquema: z.ZodType<T>, que: string): ListaCargada<T> {
	const errores: string[] = [];
	const elementos: T[] = [];
	const rutasPorId = new Map<string, string[]>();

	archivos.forEach(({ ruta, datos }) => {
		if (!Array.isArray(datos)) {
			errores.push(`${ ruta }: se esperaba un array de ${ que }`);
			return;
		}
		datos.forEach((crudo, posicion) => {
			const id = (crudo as { id?: unknown })?.id;
			const etiqueta = typeof id === 'string' ? id : `posición ${ posicion }`;
			if (typeof id === 'string') {
				rutasPorId.set(id, [...(rutasPorId.get(id) ?? []), ruta]);
			}
			const resultado = esquema.safeParse(crudo);
			if (!resultado.success) {
				resultado.error.issues.flatMap(desarmarUnion).forEach((problema) => {
					const campo = problema.path.join('.');
					errores.push(`${ ruta }: ${ etiqueta }: ${ campo ? `${ campo }: ` : '' }${ problema.message }`);
				});
				return;
			}
			elementos.push(resultado.data);
		});
	});

	[...rutasPorId].filter(([, rutas]) => rutas.length > 1).forEach(([id, rutas]) => {
		errores.push(`${ id }: id repetido (en ${ rutas.join(', ') })`);
	});

	return { elementos, errores };
}
