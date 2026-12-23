/** Los items nuevos de `specs/archivo/60-materiales-y-equipo.md` por escalón, para los tests de las tablas de botín y de los mercaderes. */

export const NIVELES_DE_ESCALON = { I: [1, 3], II: [3, 5], III: [5, 7], IV: [7, 8] } as const;
export type Escalon = keyof typeof NIVELES_DE_ESCALON;

/** Lo que vende el herrero de los dos primeros (TALL-2): el equipo y las herramientas. */
export const EQUIPO: Record<Escalon, string[]> = {
	I: [
		'bone_needle', 'skinning_knife', 'bronze_axe', 'bronze_pickaxe', 'bronze_dagger', 'bronze_sword', 'bronze_mace', 'bronze_spear',
		'gambeson', 'padded_hood', 'bronze_helm', 'buckler',
	],
	II: [
		'iron_saw', 'iron_mace', 'iron_spear', 'longbow', 'crossbow', 'iron_arrow', 'bolt', 'javelin', 'throwing_axe',
		'hardened_leather_cuirass', 'chain_coif', 'chain_leggings', 'kite_shield',
	],
	III: [
		'steel_needle', 'steel_saw', 'butchers_cleaver', 'smithing_hammer', 'steel_pickaxe', 'felling_axe', 'steel_dagger', 'silver_dagger', 'steel_longsword',
		'silver_sword', 'battle_axe', 'war_hammer', 'halberd', 'composite_bow', 'heavy_crossbow', 'steel_arrow', 'silver_arrow', 'steel_bolt',
		'brigandine', 'steel_helm', 'steel_gauntlets', 'steel_greaves', 'plate_armor', 'pavise',
	],
	IV: [
		'mithril_dagger', 'mithril_sword', 'adamantine_greatsword', 'adamantine_axe', 'adamantine_maul', 'mithril_spear', 'mithril_longbow',
		'mithril_shirt', 'orichalcum_circlet', 'orichalcum_robe', 'adamantine_plate', 'adamantine_helm', 'adamantine_shield',
	],
};

export const MATERIALES: Record<Escalon, string[]> = {
	I: ['chunk_of_copper_ore', 'chunk_of_tin_ore', 'copper_ingot', 'tin_ingot', 'bronze_ingot', 'charcoal', 'plank', 'bolt_of_cloth', 'sinew', 'antler'],
	II: ['tanned_leather'],
	III: ['chunk_of_silver_ore', 'silver_ingot', 'steel_ingot'],
	IV: [
		'chunk_of_mithril_ore', 'chunk_of_orichalcum_ore', 'chunk_of_adamantine_ore', 'mithril_ingot', 'orichalcum_ingot', 'adamantine_ingot',
	],
};
