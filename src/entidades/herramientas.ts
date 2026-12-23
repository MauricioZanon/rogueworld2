import type { DatosNombre, DatosRecoleccion } from '../datos/esquemas/componentes';
import { Cualidad, CUALIDADES } from './cualidades';
import Definiciones from './Definiciones';
import { LENTITUD_POR_DESGASTE, estaRoto, estadoDeDesgaste } from './durabilidad';
import type Entidad from './Entidad';
import { itemsEquipados } from './equipo';
import type Item from './Item';
import { Tipo } from './Tipos';

/**
 * Las herramientas (spec `specs/archivo/17-herramientas-y-recoleccion.md`, REC-1): un item sirve para lo que dicen sus `cualidades`, con
 * su nivel, si el actor lo lleva (en el inventario o puesto). No hace falta empuñarlo.
 */

/** Lo que lleva el actor: el inventario y lo puesto. */
function itemsQueLleva(actor: Entidad): Item[] {
	return [...(actor.inventarioComp?.items ?? []), ...(actor.inventarioComp ? itemsEquipados(actor) : [])];
}

/** El nivel de esa cualidad que tiene el item como herramienta: 0 si no la tiene o si está roto (DUG-3 de `specs/archivo/54-desgaste-y-reparacion.md`). */
export function nivelComoHerramienta(item: Item, cualidad: Cualidad): number {
	return estaRoto(item) ? 0 : item.cualidades?.[cualidad] ?? 0;
}

/** Por cuánto multiplica el tiempo trabajar con el item, según lo gastado que está (DUG-2); sin herramienta, 1. */
export function lentitudDe(item: Item | null): number {
	return item ? LENTITUD_POR_DESGASTE[estadoDeDesgaste(item)] : 1;
}

/** El mayor nivel de esa cualidad entre lo que lleva el actor; 0 si nada la tiene. */
export function nivelDeCualidad(actor: Entidad, cualidad: Cualidad): number {
	return Math.max(0, ...itemsQueLleva(actor).map((item) => nivelComoHerramienta(item, cualidad)));
}

/** El item que lleva con más nivel de esa cualidad (a igual nivel, el menos gastado), si llega a `nivel`; si no, `null`. */
export function herramientaPara(actor: Entidad, cualidad: Cualidad, nivel: number): Item | null {
	let mejor: Item | null = null;
	itemsQueLleva(actor).forEach((item) => {
		const suNivel = nivelComoHerramienta(item, cualidad);
		if (suNivel === 0 || suNivel < nivel) return;
		const elMejor = mejor ? nivelComoHerramienta(mejor, cualidad) : 0;
		if (suNivel > elMejor || (suNivel === elMejor && lentitudDe(item) < lentitudDe(mejor))) mejor = item;
	});
	return mejor;
}

/**
 * Por cuánto se multiplica el tiempo de un trabajo que pide esa herramienta: el nivel pedido sobre el de la que lleva (una de nivel 2 donde
 * alcanza una de 1 tarda la mitad), más lo que la hace más lenta estar gastada. Sin pedir ninguna, 1.
 */
export function tiempoConHerramienta(actor: Entidad, pedida: DatosRecoleccion['herramienta'] | undefined): number {
	if (!pedida) return 1;
	const { cualidad, nivel } = pedida;
	return nivel / Math.max(nivel, nivelDeCualidad(actor, cualidad)) * lentitudDe(herramientaPara(actor, cualidad, nivel));
}

/** El nombre de un item de los datos que tiene la cualidad a ese nivel, para los motivos (`an axe`), o `null`. */
export function ejemploDeHerramienta(cualidad: Cualidad, nivel: number): string | null {
	const ejemplo = Definiciones.todas().find((definicion) => (
		definicion.tipo === Tipo.ITEM && (definicion.cualidades?.[cualidad] ?? 0) >= nivel
	));
	return ejemplo ? conArticulo(ejemplo.nombreComp.nombre) : null;
}

/**
 * Por qué no le alcanza lo que lleva para la cualidad a ese nivel (`You need something to chop with, like an axe.`, o
 * `You need a better tool to dig, like a pickaxe.` si tiene una de menos nivel), o `undefined` si le alcanza.
 */
export function motivoSinHerramienta(actor: Entidad, cualidad: Cualidad, nivel: number): string | undefined {
	const tiene = nivelDeCualidad(actor, cualidad);
	if (tiene >= nivel) return undefined;
	const { verbo } = CUALIDADES[cualidad];
	const ejemplo = ejemploDeHerramienta(cualidad, nivel);
	const comoPor = ejemplo ? `, like ${ ejemplo }` : '';
	return tiene > 0
		? `You need a better tool to ${ verbo }${ comoPor }.`
		: `You need something to ${ verbo } with${ comoPor }.`;
}

/** `an axe`, `bread`: el nombre de una unidad con su artículo, o sin él si no se cuenta (`nombreComp.incontable`). */
export function unidadDe({ nombre, incontable }: DatosNombre): string {
	return incontable ? nombre : conArticulo(nombre);
}

/** `an axe`, `a pickaxe`: el artículo indefinido en inglés según la primera letra. */
export function conArticulo(nombre: string): string {
	return `${ /^[aeiou]/i.test(nombre) ? 'an' : 'a' } ${ nombre }`;
}
