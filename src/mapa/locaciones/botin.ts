import type Item from '../../entidades/Item';
import { IdEntidad } from '../../types/types';
import RNG from '../../utils/RNG/RNG';
import { ItemDelPlano } from './plano';

/** Entre qué fracciones de su durabilidad está lo que se encuentra (DUG-4 de `specs/archivo/54-desgaste-y-reparacion.md`). */
export const DURABILIDAD_MINIMA_DEL_BOTIN = 0.3;
export const DURABILIDAD_MAXIMA_DEL_BOTIN = 0.9;

/** Gasta los items que se gastan (DUG-4), con una tirada del `RNG` en curso por cada uno: lo que se encuentra ya se usó. */
export function gastarBotin(items: readonly Item[]): void {
	items.forEach((item) => {
		if (item.durabilidadMaxima === undefined) return;
		const minima = Math.ceil(item.durabilidadMaxima * DURABILIDAD_MINIMA_DEL_BOTIN);
		item.durabilidad = RNG.getRandomEntre(minima, Math.floor(item.durabilidadMaxima * DURABILIDAD_MAXIMA_DEL_BOTIN));
	});
}

/** Los items mágicos (MAGI-5 de `specs/archivo/38-contenido-magico.md`), por el nivel desde el que aparecen en el botín. */
export const OBJETOS_MAGICOS: { desde: number, id: IdEntidad }[] = [
	{ desde: 3, id: 'ring_of_protection' },
	{ desde: 3, id: 'ring_of_strength' },
	{ desde: 3, id: 'owl_amulet' },
	{ desde: 3, id: 'amulet_of_warmth' },
	{ desde: 3, id: 'venom_dagger' },
	{ desde: 4, id: 'ring_of_the_depths' },
	{ desde: 4, id: 'arcane_amulet' },
	{ desde: 4, id: 'frost_blade' },
	{ desde: 4, id: 'flame_sword' },
	{ desde: 4, id: 'arcane_staff' },
	{ desde: 4, id: 'runic_pickaxe' },
];

/**
 * Lo que guardan los cofres y los sarcófagos de las locaciones nuevas (spec `specs/archivo/30-locaciones-procedurales.md`, LOCN-5 a LOCN-8),
 * por el nivel desde el que aparece: con más nivel, mejores cosas (y también las de antes).
 */
const BOTIN: { desde: number, id: IdEntidad, cantidad?: [number, number] }[] = [
	{ desde: 1, id: 'healing_potion' },
	{ desde: 1, id: 'bandage', cantidad: [2, 3] },
	{ desde: 1, id: 'healing_herb', cantidad: [1, 3] },
	{ desde: 1, id: 'torch' },
	{ desde: 1, id: 'arrow', cantidad: [8, 15] },
	// Los pergaminos (PERG-4 de `specs/archivo/34-mana-y-hechizos.md`): los fáciles desde el nivel 1, los demás después.
	{ desde: 1, id: 'scroll_of_light' as IdEntidad },
	{ desde: 1, id: 'scroll_of_mend_wounds' as IdEntidad },
	{ desde: 1, id: 'scroll_of_withering_touch' as IdEntidad },
	{ desde: 2, id: 'scroll_of_fire_dart' as IdEntidad },
	{ desde: 2, id: 'scroll_of_cats_eyes' as IdEntidad },
	{ desde: 2, id: 'scroll_of_stoneskin' as IdEntidad },
	{ desde: 2, id: 'scroll_of_daze' as IdEntidad },
	{ desde: 2, id: 'scroll_of_enfeeble' as IdEntidad },
	{ desde: 2, id: 'scroll_of_shadow_veil' as IdEntidad },
	{ desde: 3, id: 'scroll_of_frost_blast' as IdEntidad },
	{ desde: 3, id: 'scroll_of_cleanse' as IdEntidad },
	{ desde: 3, id: 'scroll_of_tremor' as IdEntidad },
	{ desde: 3, id: 'scroll_of_shape_earth' as IdEntidad },
	{ desde: 2, id: 'short_sword' },
	{ desde: 2, id: 'wooden_shield' },
	{ desde: 2, id: 'leather_armor' },
	{ desde: 2, id: 'lantern' },
	{ desde: 2, id: 'lockpick', cantidad: [1, 3] },
	{ desde: 2, id: 'antidote' },
	{ desde: 3, id: 'long_sword' },
	{ desde: 3, id: 'chain_mail' },
	{ desde: 3, id: 'short_bow' },
	{ desde: 3, id: 'leather_backpack' },
	// Los grimorios (CNH-4 de `specs/archivo/35-aprender-hechizos.md`), desde el nivel 3.
	{ desde: 3, id: 'tome_of_the_elements' },
	{ desde: 3, id: 'book_of_the_mind' },
	{ desde: 3, id: 'book_of_stone' },
	{ desde: 3, id: 'black_grimoire' },
	// Lo que abre las barreras mágicas (BMC-4 de `specs/archivo/37-barreras-magicas.md`), al final: el botín de antes no cambia.
	{ desde: 2, id: 'scroll_of_break_seal' },
	{ desde: 2, id: 'water_breathing_potion' },
	{ desde: 2, id: 'bitter_tonic' },
	{ desde: 3, id: 'scroll_of_water_breathing' },
	{ desde: 3, id: 'scroll_of_inner_warmth' },
	{ desde: 4, id: 'scroll_of_shape_stone' },
	// La alquimia (MAGA-6 de `specs/archivo/38-contenido-magico.md`) y los items mágicos (MAGI-5), al final: el botín de antes no cambia.
	{ desde: 2, id: 'alchemists_notes' },
	{ desde: 2, id: 'mana_potion' },
	...OBJETOS_MAGICOS,
];

/**
 * Un objeto mágico al azar (con el `RNG`) de los que corresponden al nivel (MAGL-2 de `specs/archivo/38-contenido-magico.md`): lo que guarda la
 * bóveda arcana. Antes del nivel 3, uno del 3.
 */
export function objetoMagico(nivel: number): ItemDelPlano {
	const posibles = OBJETOS_MAGICOS.filter(({ desde }) => desde <= Math.max(nivel, 3));
	return { id: RNG.getElementoRandom(posibles).id, cantidad: 1 };
}

/** `cuantos` items al azar (con el `RNG`) de los que corresponden al nivel, y monedas: 5 por nivel. */
export function botin(nivel: number, cuantos: number): ItemDelPlano[] {
	const posibles = BOTIN.filter(({ desde }) => desde <= nivel);
	const items: ItemDelPlano[] = [];
	for (let i = 0; i < cuantos; i++) {
		const { id, cantidad } = RNG.getElementoRandom(posibles);
		items.push({ id, cantidad: cantidad ? RNG.getRandomEntre(...cantidad) : 1 });
	}
	items.push({ id: 'coin', cantidad: 5 * nivel });
	return items;
}
