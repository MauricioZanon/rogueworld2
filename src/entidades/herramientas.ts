import { Cualidad, CUALIDADES } from './cualidades';
import Definiciones from './Definiciones';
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

/** El mayor nivel de esa cualidad entre lo que lleva el actor; 0 si nada la tiene. */
export function nivelDeCualidad(actor: Entidad, cualidad: Cualidad): number {
	return Math.max(0, ...itemsQueLleva(actor).map((item) => item.cualidades?.[cualidad] ?? 0));
}

/** El item que lleva con más nivel de esa cualidad, si llega a `nivel`; si no, `null`. */
export function herramientaPara(actor: Entidad, cualidad: Cualidad, nivel: number): Item | null {
	let mejor: Item | null = null;
	itemsQueLleva(actor).forEach((item) => {
		const suNivel = item.cualidades?.[cualidad] ?? 0;
		if (suNivel >= nivel && suNivel > (mejor?.cualidades?.[cualidad] ?? 0)) mejor = item;
	});
	return mejor;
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

/** `an axe`, `a pickaxe`: el artículo indefinido en inglés según la primera letra. */
export function conArticulo(nombre: string): string {
	return `${ /^[aeiou]/i.test(nombre) ? 'an' : 'a' } ${ nombre }`;
}
