import { Tipo } from '../entidades/Tipos';
import { cargarLista } from './cargarLista';
import { DatosReparacion, Definicion, DefinicionItem } from './esquemas/definiciones';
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
	/** El archivo de cada definición, por id, para los errores de las reparaciones. */
	rutas?: Map<string, string>,
};

/**
 * Valida las recetas (`esquemaReceta`, spec `specs/archivo/21-recetas-y-crafteo.md`, RCD-2): cada una con su esquema, que los ids no se
 * repitan y sus referencias: el resultado es un item (apilable si sale más de uno) o una feature (de a una), los
 * componentes son items, `cerca` son features y la skill es una de crafteo. Una referencia a una definición que existe
 * pero no pasó su validación no se informa: ya tiene su error. No lanza errores: los devuelve para que
 * `cargarDefiniciones` los informe junto a los de las definiciones.
 * También valida cómo se reparan los items (DUR-3 de `specs/archivo/54-desgaste-y-reparacion.md`): las referencias de cada `reparacion`, y que todo
 * item con `durabilidad` tenga una o una receta que lo dé.
 */
export function cargarRecetas(archivos: ArchivoDeDatos[], { definiciones, existentes, abstractas, skills, rutas }: ReferenciasDeRecetas): RecetasCargadas {
	const { elementos, errores } = cargarLista(archivos, esquemaReceta, 'recetas');
	const rutaDe = (id: string): string => archivos.find(({ datos }) => Array.isArray(datos)
		&& datos.some((dato) => (dato as { id?: unknown })?.id === id))?.ruta ?? `${ TIPO_RECETAS }.json`;

	type Informar = (campo: string, detalle: string) => void;

	/** La definición referida si existe, es válida y es de uno de esos tipos; si no, informa y devuelve `null`. */
	const buscarReferida = (error: Informar, campo: string, id: string, tipos: Tipo[], que: string): Definicion | null => {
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

	/** Lo que tienen en común una receta y una reparación: los componentes son items, `cerca` son features y la skill es una de crafteo. */
	const validarRequisitos = (error: Informar, campo: string, { componentes, cerca, skill: idSkill }: DatosReparacion): void => {
		componentes.forEach((alternativas, i) => alternativas.forEach((alternativa, j) => {
			buscarReferida(error, `${ campo }componentes.${ i }.${ j }.id`, alternativa.id, [Tipo.ITEM], 'un item');
		}));
		(cerca ?? []).forEach((feature, i) => buscarReferida(error, `${ campo }cerca.${ i }`, feature, [Tipo.FEATURE], 'una feature'));
		if (idSkill === undefined) return;
		const skill = skills.get(idSkill);
		if (!skill) {
			error(`${ campo }skill`, `no existe la skill: ${ idSkill }`);
		} else if (skill.aplica !== 'crafteo') {
			error(`${ campo }skill`, `${ idSkill } no es una skill de crafteo (es de ${ skill.aplica })`);
		}
	};

	elementos.forEach((receta) => {
		const error: Informar = (campo, detalle) => {
			errores.push(`${ rutaDe(receta.id) }: ${ receta.id }: ${ campo }: ${ detalle }`);
		};
		const { id, cantidad = 1 } = receta.resultado;
		// Un terreno se construye (COND-1 de `specs/archivo/23-construccion-y-muebles.md`), como una feature: de a uno.
		const resultado = buscarReferida(error, 'resultado.id', id, [Tipo.ITEM, Tipo.FEATURE, Tipo.TERRENO], 'un item, una feature ni un terreno');
		if (resultado?.tipo === Tipo.FEATURE && cantidad > 1) {
			error('resultado.cantidad', `${ id } es una feature: sale de a una`);
		} else if (resultado?.tipo === Tipo.TERRENO && cantidad > 1) {
			error('resultado.cantidad', `${ id } es un terreno: sale de a uno`);
		} else if (resultado?.tipo === Tipo.ITEM && cantidad > 1 && !resultado.apilable) {
			error('resultado.cantidad', `${ id } no es apilable: no puede salir más de 1`);
		}
		(receta.terrenos ?? []).forEach((terreno, i) => buscarReferida(error, `terrenos.${ i }`, terreno, [Tipo.TERRENO], 'un terreno'));
		if (receta.terrenos && resultado?.tipo === Tipo.ITEM) error('terrenos', `${ id } es un item: no se construye en un terreno`);
		if (receta.techa && resultado && !resultado.flags?.includes('TECHADO')) error('techa', `${ id } no está techado (le falta el flag TECHADO)`);
		if (receta.juntoAMuro && resultado?.tipo === Tipo.ITEM) error('juntoAMuro', `${ id } es un item: no se construye`);
		if (receta.sobre !== undefined) {
			buscarReferida(error, 'sobre', receta.sobre, [Tipo.FEATURE], 'una feature');
			if (resultado && resultado.tipo !== Tipo.FEATURE) error('sobre', `${ id } no es una feature: no puede reemplazar a otra`);
		}
		(receta.devuelve ?? []).forEach((devuelto, i) => {
			const item = buscarReferida(error, `devuelve.${ i }.id`, devuelto.id, [Tipo.ITEM], 'un item');
			if (item?.tipo === Tipo.ITEM && (devuelto.cantidad ?? 1) > 1 && !item.apilable) {
				error(`devuelve.${ i }.cantidad`, `${ devuelto.id } no es apilable: no puede salir más de 1`);
			}
		});
		validarRequisitos(error, '', receta);
	});

	const conReceta = new Set(elementos.map(({ resultado }) => resultado.id));
	definiciones.forEach((definicion) => {
		if (definicion.tipo !== Tipo.ITEM) return;
		const { id, durabilidad, reparacion } = definicion as DefinicionItem;
		const error: Informar = (campo, detalle) => {
			errores.push(`${ rutas?.get(id) ?? 'items.json' }: ${ id }: ${ campo }: ${ detalle }`);
		};
		if (reparacion) validarRequisitos(error, 'reparacion.', reparacion);
		if (durabilidad !== undefined && !reparacion && !conReceta.has(id)) {
			error('durabilidad', 'no se podría reparar: hace falta una receta que lo dé o una reparacion');
		}
	});
	return { recetas: elementos, errores };
}
