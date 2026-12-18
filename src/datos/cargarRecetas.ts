import { Tipo } from '../entidades/Tipos';
import { cargarLista } from './cargarLista';
import { Definicion } from './esquemas/definiciones';
import { DatosReceta, esquemaReceta } from './esquemas/recetas';
import { DatosSkill } from './esquemas/skills';
import type { ArchivoDeDatos } from './index';

/** El nombre de los archivos de recetas: `recetas.json` o los de la carpeta `recetas/`. */
export const TIPO_RECETAS = 'recetas';

export type RecetasCargadas = {
	/** En el orden de los archivos: es el orden en que se muestran. */
	recetas: DatosReceta[],
	/** Los problemas encontrados, con el archivo, el id y el campo, como los de `cargarDefiniciones`. */
	errores: string[],
};

/** Lo que necesita `cargarRecetas` de las demás definiciones y de las skills. */
export type ReferenciasDeRecetas = {
	/** Las definiciones válidas, por id. */
	definiciones: Map<string, Definicion>,
	/** Los ids de todas las definiciones, también las inválidas y las abstractas. */
	existentes: Set<string>,
	abstractas: Set<string>,
	skills: Map<string, DatosSkill>,
};

/**
 * Valida las recetas (`esquemaReceta`, spec `specs/archivo/21-recetas-y-crafteo.md`, RCD-2): cada una con su esquema, que los ids no se
 * repitan y sus referencias: el resultado es un item (apilable si sale más de uno) o una feature (de a una), los
 * componentes son items, `cerca` son features y la skill es una de crafteo. Una referencia a una definición que existe
 * pero no pasó su validación no se informa: ya tiene su error. No lanza errores: los devuelve para que
 * `cargarDefiniciones` los informe junto a los de las definiciones.
 */
export function cargarRecetas(archivos: ArchivoDeDatos[], { definiciones, existentes, abstractas, skills }: ReferenciasDeRecetas): RecetasCargadas {
	const { elementos, errores } = cargarLista(archivos, esquemaReceta, 'recetas');
	const rutaDe = (id: string): string => archivos.find(({ datos }) => Array.isArray(datos)
		&& datos.some((dato) => (dato as { id?: unknown })?.id === id))?.ruta ?? `${ TIPO_RECETAS }.json`;

	elementos.forEach((receta) => {
		const error = (campo: string, detalle: string): void => {
			errores.push(`${ rutaDe(receta.id) }: ${ receta.id }: ${ campo }: ${ detalle }`);
		};
		/** La definición referida si existe, es válida y es de uno de esos tipos; si no, informa y devuelve `null`. */
		const referida = (campo: string, id: string, tipos: Tipo[], que: string): Definicion | null => {
			const definicion = definiciones.get(id);
			if (!existentes.has(id)) {
				error(campo, `no existe: ${ id }`);
			} else if (abstractas.has(id)) {
				error(campo, `${ id } es abstracta: solo sirve para heredar de ella`);
			} else if (definicion && !tipos.includes(definicion.tipo)) {
				error(campo, `${ id } no es ${ que } (es ${ definicion.tipo })`);
			} else {
				return definicion ?? null;
			}
			return null;
		};

		const { id, cantidad = 1 } = receta.resultado;
		// Un terreno se construye (COND-1 de `specs/archivo/23-construccion-y-muebles.md`), como una feature: de a uno.
		const resultado = referida('resultado.id', id, [Tipo.ITEM, Tipo.FEATURE, Tipo.TERRENO], 'un item, una feature ni un terreno');
		if (resultado?.tipo === Tipo.FEATURE && cantidad > 1) {
			error('resultado.cantidad', `${ id } es una feature: sale de a una`);
		} else if (resultado?.tipo === Tipo.TERRENO && cantidad > 1) {
			error('resultado.cantidad', `${ id } es un terreno: sale de a uno`);
		} else if (resultado?.tipo === Tipo.ITEM && cantidad > 1 && !resultado.apilable) {
			error('resultado.cantidad', `${ id } no es apilable: no puede salir más de 1`);
		}
		receta.componentes.forEach((alternativas, i) => alternativas.forEach((alternativa, j) => {
			referida(`componentes.${ i }.${ j }.id`, alternativa.id, [Tipo.ITEM], 'un item');
		}));
		(receta.cerca ?? []).forEach((feature, i) => referida(`cerca.${ i }`, feature, [Tipo.FEATURE], 'una feature'));
		if (receta.skill !== undefined) {
			const skill = skills.get(receta.skill);
			if (!skill) {
				error('skill', `no existe la skill: ${ receta.skill }`);
			} else if (skill.aplica !== 'crafteo') {
				error('skill', `${ receta.skill } no es una skill de crafteo (es de ${ skill.aplica })`);
			}
		}
	});
	return { recetas: elementos, errores };
}
