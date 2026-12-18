import { Tipo } from '../entidades/Tipos';
import { cargarLista } from './cargarLista';
import { Definicion } from './esquemas/definiciones';
import { DatosHechizo, esquemaHechizo } from './esquemas/hechizos';
import { DatosSkill } from './esquemas/skills';
import type { ArchivoDeDatos } from './index';

/** El nombre de los archivos de hechizos: `hechizos.json` o los de la carpeta `hechizos/`. */
export const TIPO_HECHIZOS = 'hechizos';

export type HechizosCargados = {
	/** En el orden de los archivos. */
	hechizos: DatosHechizo[],
	/** Los problemas encontrados, con el archivo, el id y el campo, como los de `cargarDefiniciones`. */
	errores: string[],
};

/** Lo que necesita `cargarHechizos` de las demás definiciones, las skills y los efectos. */
export type ReferenciasDeHechizos = {
	/** Las definiciones válidas, por id. */
	definiciones: Map<string, Definicion>,
	skills: Map<string, DatosSkill>,
	efectos: Set<string>,
};

/**
 * Valida los hechizos (`esquemaHechizo`, spec `specs/archivo/34-mana-y-hechizos.md`, HEZD-4): cada uno con su esquema, que los ids no se
 * repitan y sus referencias: la escuela es una skill de `hechizo`, los efectos existen y los terrenos de `transforma` son
 * terrenos. No lanza errores: los devuelve para que `cargarDefiniciones` los informe junto a los de las definiciones.
 */
export function cargarHechizos(archivos: ArchivoDeDatos[], { definiciones, skills, efectos }: ReferenciasDeHechizos): HechizosCargados {
	const { elementos, errores } = cargarLista(archivos, esquemaHechizo, TIPO_HECHIZOS);
	const rutaDe = (id: string): string => archivos.find(({ datos }) => Array.isArray(datos)
		&& datos.some((dato) => (dato as { id?: unknown })?.id === id))?.ruta ?? `${ TIPO_HECHIZOS }.json`;

	elementos.forEach((hechizo) => {
		const error = (campo: string, detalle: string): void => {
			errores.push(`${ rutaDe(hechizo.id) }: ${ hechizo.id }: ${ campo }: ${ detalle }`);
		};
		if (skills.get(hechizo.escuela)?.aplica !== 'hechizo') {
			error('escuela', `no es una escuela: ${ hechizo.escuela }`);
		}
		const revisarEfectos = (campo: string, ids: readonly string[] | undefined): void => {
			(ids ?? []).forEach((id, i) => {
				if (!efectos.has(id)) error(`${ campo }.${ i }`, `no existe el efecto: ${ id }`);
			});
		};
		revisarEfectos('hace.aplica', hechizo.hace.aplica);
		revisarEfectos('hace.quita', hechizo.hace.quita);
		revisarEfectos('contragolpe.aplica', hechizo.contragolpe.aplica);
		(hechizo.hace.transforma ?? []).forEach((cambio, i) => {
			(['de', 'a'] as const).forEach((campo) => {
				if (definiciones.get(cambio[campo])?.tipo !== Tipo.TERRENO) error(`hace.transforma.${ i }.${ campo }`, `no existe el terreno: ${ cambio[campo] }`);
			});
		});
	});
	return { hechizos: elementos, errores };
}
