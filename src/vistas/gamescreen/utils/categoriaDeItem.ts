import { RegistroDeRecetas } from '../../../entidades/crafteo/RegistroDeRecetas';
import { Cualidad } from '../../../entidades/cualidades';
import Definiciones from '../../../entidades/Definiciones';
import type Item from '../../../entidades/Item';

/**
 * Las categorías del inventario (MEN-2 de `specs/mejoras-menores.md`), en el orden en que se muestran. No están en los datos: salen de para qué
 * sirve cada item, así que uno nuevo cae solo en la suya.
 */
export const CATEGORIAS_DE_ITEMS = [
	'Weapons and ammunition', 'Armor and clothing', 'Tools and light', 'Food and drink', 'Medicine and potions', 'Books and scrolls', 'Materials', 'Other',
] as const;
export type CategoriaDeItem = typeof CATEGORIAS_DE_ITEMS[number];

/** Las cualidades que también tiene un arma: una hoja que solo corta o carnea en su nivel más bajo es un arma; con otra, una herramienta. */
function esHerramienta({ cualidades }: Item): boolean {
	return Object.entries(cualidades ?? {}).some(([cualidad, nivel]) => {
		const deArma = (cualidad as Cualidad) === 'CORTAR' || (cualidad as Cualidad) === 'CARNEAR';
		return !deArma || nivel > 1;
	});
}

/** Lo que va con las luces: la luz, lo que la prende y lo que la recarga. */
function esDeLuz(item: Item): boolean {
	return !!item.luzComp || item.flags.has('ENCENDEDOR') || Definiciones.todas().some(({ luzComp }) => luzComp && 'recarga' in luzComp && luzComp.recarga === item.id);
}

/** Si alguna arma lo dispara. Las piedras de la honda no: son un material. */
function esMunicion(item: Item): boolean {
	return !item.arrojadizoComp && Definiciones.todas().some(({ armaComp }) => armaComp?.disparo?.municion.includes(item.id));
}

/** Si sirve para hacer, sembrar o pescar algo, o se le saca algo (un cadáver). */
function esMaterial(item: Item): boolean {
	return !!item.semillaComp || !!item.cebo || !!item.recoleccion
		|| RegistroDeRecetas.todas().some(({ componentes }) => componentes.some((alternativas) => alternativas.some(({ id }) => id === item.id)));
}

/** La categoría del item: la primera que le corresponde, de lo más específico a lo más general. */
export function categoriaDeItem(item: Item): CategoriaDeItem {
	if (item.armaduraComp) return 'Armor and clothing';
	if (item.lecturaComp || item.pergaminoComp) return 'Books and scrolls';
	// Lo que saca el hambre o la sed; lo demás que se come o se bebe es para curarse o por su efecto.
	if (item.usoComp) return item.usoComp.alivia ? 'Food and drink' : 'Medicine and potions';
	if (esHerramienta(item) || esDeLuz(item)) return 'Tools and light';
	if (item.armaComp || esMunicion(item)) return 'Weapons and ammunition';
	if (esMaterial(item)) return 'Materials';
	return item.arrojadizoComp ? 'Weapons and ammunition' : 'Other';
}
