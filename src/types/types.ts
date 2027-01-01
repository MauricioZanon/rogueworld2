import Entidad from '../entidades/Entidad';

/**
 * Flags que puede tener una entidad. La lógica de juego identifica entidades por sus flags, nunca por su nombre.
 * - `PISO`: terreno transitable sobre el que se puede construir (lo usa la generación de dungeons).
 * - `SUBIDA` / `BAJADA`: features que permiten cambiar de nivel.
 * - `JUGADOR`: la entidad controlada por el jugador.
 * - `ABRE_PUERTAS`: actores que pueden abrir y cerrar puertas (terrenos con `abrir` / `cerrar`).
 * - `AGUA`: terreno del que se puede beber (estando encima o al lado, ver `actividades/consumir.ts`).
 * - `QUEMA`: feature que quema a quien está en su tile (el fuego, la fogata; ver `entidades/fuego/Fuego.ts`).
 * - `ENCENDEDOR`: item con el que se encienden luces y se prende fuego (el yesquero; ver `entidades/luces.ts`).
 * - `ANIMAL`: actor que se puede cazar: atacarlo está permitido aunque sea neutral, y lo provoca (ver
 *   `acciones/motivoParaNoAtacar.ts`).
 * - `ROMPE_PUERTAS`: actor que rompe a golpes las puertas que no abre (los no muertos; ver `entidades/romper.ts`).
 * - `LEE`: actor que sabe leer (ver `entidades/lectura.ts`).
 * - `NADA`: actor que nada: cruza el agua profunda (su `paso`; ver `entidades/transitabilidad.ts`).
 * - `PLATA`: arma o munición de plata, que daña más a los `NO_MUERTO` (ver `MULTIPLICADOR_CONTRA_NO_MUERTOS` en `entidades/combate.ts`).
 * - `ENCANTADO`: arma encantada: su golpe cuenta como magia para quien solo se lastima así (`soloLoDaña`, ver `entidades/rasgos.ts`).
 * - `NO_MUERTO`: actor muerto que anda (la plantilla `undead`).
 */
export const FLAGS = [
	'INTRANSITABLE',
	'OPACO',
	'PISO',
	'SUBIDA',
	'BAJADA',
	'JUGADOR',
	'ABRE_PUERTAS',
	'AGUA',
	'QUEMA',
	'ENCENDEDOR',
	'ANIMAL',
	'ROMPE_PUERTAS',
	'LEE',
	'NADA',
	'ESTRECHO',
	'TECHADO',
	'HIELO',
	'PLATA',
	'ENCANTADO',
	'NO_MUERTO',
	'DEL_PANTANO',
] as const;

export type Flag = typeof FLAGS[number];

/**
 * Ids de las entidades que el código usa directamente (`EntidadFactory.crearEntidad('...')` u `obtenerDefinicion('...')`).
 * No son todos los de `entidades.json`: una definición que solo se referencia desde los datos (por ejemplo,
 * desde `pisoEquivalente`) no hace falta agregarla acá. Un test verifica que cada id exista en los datos.
 */
export const IDS_ENTIDADES = [
	'grass_floor', 'dirt_floor', 'stone_floor', 'wooden_floor', 'brick_floor',
	'dirt_wall', 'stone_wall', 'wooden_wall', 'brick_wall',
	'iron_fence', 'closed_door', 'open_door', 'shallow_water', 'deep_water',
	'ash_floor', 'tree', 'iron_vein', 'copper_vein', 'tin_vein', 'silver_vein',
	'downstairs', 'upstairs', 'grave', 'sarcophagus', 'pile_of_bones', 'altar', 'fire', 'campfire', 'brazier',
	'berry_bush', 'bush', 'loose_stones', 'yarrow_plant',
	'rusty_dagger', 'short_sword', 'long_sword', 'wooden_shield', 'club', 'axe', 'spear', 'leather_armor', 'chain_mail', 'short_bow', 'sling', 'bone', 'bread', 'arrow', 'coin', 'stone',
	'healing_potion', 'healing_herb', 'antidote', 'bandage', 'sprig_of_yarrow', 'berry', 'flask_of_water', 'empty_flask', 'flask_of_unboiled_water', 'well', 'dead_crop', 'tilled_soil', 'salt_deposit', 'wheat_seed', 'turnip_seed', 'onion_seed', 'torch', 'lantern', 'flask_of_lamp_oil', 'tinderbox',
	'pickaxe', 'shovel', 'log', 'branch', 'plant_fiber', 'chunk_of_iron_ore',
	'goblin', 'goblin_archer', 'goblin_shaman', 'skeleton', 'zombie', 'player',
	'rabbit', 'deer', 'boar', 'wolf', 'bear', 'giant_bat', 'giant_rat', 'giant_spider', 'chunk_of_raw_meat', 'hide',
	'locked_mausoleum_door', 'closed_mausoleum_door', 'open_mausoleum_door', 'barred_door_north', 'barred_door_south', 'barred_door_east', 'barred_door_west', 'broken_door',
	'rubble', 'brambles', 'portcullis', 'raised_portcullis', 'lever_up', 'lever_down', 'mausoleum_key', 'lockpick', 'crowbar',
	'fletchers_handbook', 'herbal', 'leather_armor_pattern',
	'wooden_chest', 'locked_wooden_chest', 'broken_chest', 'barrel', 'fiber_sack', 'leather_backpack',
	'palisade', 'straw_bed', 'squire', 'mercenary', 'veteran_mercenary', 'captive', 'hound', 'bandit', 'bandit_archer', 'bandit_captain', 'deserter_knight', 'goblin_warchief', 'barrow_lord', 'elder_wyvern', 'cave_bear', 'wyvern', 'iron_bound_chest', 'iron_key',
	'villager', 'merchant', 'blacksmith', 'healer', 'guard', 'furnace', 'anvil',
	'hermit', 'shrine_of_flame', 'shrine_of_life', 'shrine_of_thought', 'shrine_of_stone', 'shrine_of_shadow',
	'tome_of_the_elements', 'book_of_the_mind', 'book_of_stone', 'black_grimoire',
	'sealed_door', 'sealed_portcullis', 'living_rock', 'flooded_passage', 'cursed_mire', 'water_breathing_potion', 'bitter_tonic',
	'scroll_of_break_seal', 'scroll_of_water_breathing', 'scroll_of_inner_warmth', 'scroll_of_shape_stone',
	'necromancer', 'alchemists_notes', 'mana_potion', 'alchemy_bench', 'glowcap_cluster', 'bitterroot_plant', 'waterweed', 'frostbloom_plant',
	'ring_of_protection', 'ring_of_strength', 'owl_amulet', 'amulet_of_warmth', 'venom_dagger', 'ring_of_the_depths', 'arcane_amulet',
	'frost_blade', 'flame_sword', 'arcane_staff', 'runic_pickaxe', 'parcel',
	// Las de las locaciones por nivel (spec `specs/archivo/62-locaciones-por-nivel.md`).
	'war_wolf', 'plank_floor', 'dirt_road', 'masonry_wall', 'steep_slope', 'windswept_snow', 'collapsed_passage', 'narrow_vent', 'barred_gate_north', 'barred_gate_south', 'open_gate_north', 'open_gate_south', 'millstone', 'unfinished_forge', 'dwarven_forge', 'inn_bed', 'bookshelf', 'wyvern_nest', 'fireplace', 'smoking_rack', 'snare', 'ripe_wheat', 'spiked_pit', 'forge', 'skinning_knife', 'iron_mace', 'iron_spear', 'iron_arrow', 'iron_ingot', 'steel_ingot', 'steel_longsword', 'steel_dagger', 'steel_arrow', 'deep_kings_pattern_book', 'treatise_on_the_deep_metals', 'flour', 'wheat', 'warming_draught', 'gatekeeper', 'master_blacksmith', 'librarian', 'alchemist', 'innkeeper', 'sorcerer', 'tower_golem', 'piece_of_dried_meat', 'flask_of_beer', 'mithril_ingot', 'adamantine_ingot', 'orichalcum_ingot',
	// El ganado (spec `specs/archivo/68-domar-y-criar.md`).
	'goat', 'sheep', 'hen', 'fence', 'closed_fence_gate', 'open_fence_gate', 'trough', 'bundle_of_hay', 'turnip', 'egg', 'flask_of_milk', 'wool',
	// Las del subsuelo profundo (spec `specs/archivo/63-subsuelo-profundo.md`).
	'chasm_descent', 'chasm_ascent', 'mithril_sword', 'mithril_shirt', 'mithril_longbow', 'adamantine_axe', 'adamantine_shield',
] as const;

export type IdEntidad = typeof IDS_ENTIDADES[number];

/** Prototipos por id. Es un `Map` de `string`: los datos pueden tener ids que no están en `IdEntidad`. */
export type ListaEntidades = Map<string, Entidad>;
