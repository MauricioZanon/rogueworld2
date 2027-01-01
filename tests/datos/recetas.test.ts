import { cargarDefiniciones } from '../../src/datos/cargarDefiniciones';
import { ARCHIVOS_DE_DATOS, ArchivoDeDatos } from '../../src/datos/index';
import { CATEGORIAS_DE_RECETAS } from '../../src/datos/esquemas/recetas';
import { RegistroDeRecetas } from '../../src/entidades/crafteo/RegistroDeRecetas';
import { vistaDelCrafteo } from '../../src/entidades/crafteo/crafteo';
import Definiciones from '../../src/entidades/Definiciones';
import EntidadFactory from '../../src/entidades/EntidadFactory';
import { RegistroDeSkills } from '../../src/entidades/skills/RegistroDeSkills';
import { experienciaParaNivel } from '../../src/entidades/skills/niveles';
import { Stats } from '../../src/entidades/stats/stats';
import { Tipo } from '../../src/entidades/Tipos';
import { EventManager } from '../../src/utils/event-manager/eventManager';

/** Los datos de las recetas, las skills de crafteo y el ritmo (spec `specs/archivo/21-recetas-y-crafteo.md`, punto 1). */

const RECETA = {
	id: 'cosa_hecha',
	categoria: 'herramientas',
	resultado: { id: 'stone_knife' },
	componentes: [[{ id: 'stone' }]],
	tiempo: 60,
};

/** Los datos del juego con una receta más (las demás quedan: el jugador y los libros las nombran). */
function cargarCon(receta: Record<string, unknown>): ReturnType<typeof cargarDefiniciones> {
	const archivos = ARCHIVOS_DE_DATOS.map((archivo) => JSON.parse(JSON.stringify(archivo)) as ArchivoDeDatos);
	(archivos.find(({ ruta }) => ruta === 'recetas.json').datos as unknown[]).push(receta);
	return cargarDefiniciones(archivos);
}

beforeEach(() => {
	EventManager.reiniciar();
});

describe('las recetas de los datos (RCD-1, RCD-2)', () => {

	test('cargan y quedan en el registro, en el orden de los datos y congeladas', () => {
		const ids = RegistroDeRecetas.todas().map(({ id }) => id);

		expect(ids).toEqual([
			'stone_knife', 'stone_axe', 'stone_spear', 'torch', 'campfire', 'piece_of_roasted_meat',
			// Cocinar y conservar (spec `specs/archivo/55-agricultura-y-conservacion.md`).
			'piece_of_roasted_fish', 'roasted_turnip', 'fried_egg', 'boil_water', 'flour', 'porridge', 'bread', 'onion_soup', 'stew', 'wheel_of_cheese', 'piece_of_smoked_meat', 'batch_of_smoked_meat',
			'piece_of_smoked_fish', 'batch_of_smoked_fish', 'piece_of_dried_meat', 'batch_of_dried_meat', 'handful_of_dried_berries', 'batch_of_dried_berries', 'piece_of_salted_meat',
			'bandage', 'splint', 'yarrow_poultice', 'willow_tea', 'short_bow', 'arrows', 'leather_armor',
			// La ropa de abrigo (CLIN-5 de `specs/archivo/31-clima-y-temperatura.md`).
			'leather_cap', 'leather_bracers', 'leather_boots', 'leather_trousers', 'hide_coat',
			// La de lana y lo del corral (spec `specs/archivo/68-domar-y-criar.md`).
			'wool_coat',
			// Las mochilas (CTX-3 de `specs/archivo/24-contenedores.md`).
			'fiber_sack', 'leather_backpack',
			// Construcción y herrería (spec `specs/archivo/23-construccion-y-muebles.md`, punto 5).
			'stone_hammer', 'fishing_rod', 'palisade', 'wooden_wall', 'closed_door', 'fence', 'closed_fence_gate',
			// El techo, los muros, las trancas y las trampas (spec `specs/archivo/56-refugio-y-base.md`).
			'door_bar', 'plank_floor', 'roof', 'masonry_wall', 'snare', 'fish_trap', 'raft', 'spiked_pit',
			'straw_bed', 'wooden_chest',
			// La despensa, el sótano, el molino de mano, el ahumadero y el secadero (spec `specs/archivo/55-agricultura-y-conservacion.md`).
			'pantry', 'trough', 'root_cellar', 'quern', 'smoking_rack', 'drying_rack',
			// El carro (MOND-4 de `specs/archivo/43-monturas-y-carros.md`).
			'wooden_cart',
			'workbench', 'furnace', 'fireplace', 'iron_ingot', 'anvil', 'nails', 'hammer', 'cooking_pot',
			'axe', 'pickaxe', 'short_sword', 'wooden_shield',
			// La alquimia (MAGA-4 y MAGA-5 de `specs/archivo/38-contenido-magico.md`).
			'alchemy_bench', 'healing_potion', 'antidote', 'poppy_tincture', 'bitter_tonic', 'mana_potion', 'warming_draught', 'water_breathing_potion',
			// Los metales, los talleres, las herramientas, las armas y las armaduras (spec `specs/archivo/60-materiales-y-equipo.md`).
			'charcoal_kiln', 'forge', 'finish_forge', 'loom', 'tanning_rack', 'charcoal', 'planks', 'bolt_of_cloth', 'bundles_of_hay', 'tanned_leather', 'copper_ingot', 'tin_ingot',
			'bronze_ingot', 'silver_ingot', 'steel_ingot', 'mithril_ingot', 'orichalcum_ingot', 'adamantine_ingot', 'bone_needle', 'skinning_knife',
			'bronze_axe', 'bronze_pickaxe', 'iron_saw', 'steel_needle', 'steel_saw', 'butchers_cleaver', 'smithing_hammer', 'steel_pickaxe', 'felling_axe',
			'bronze_dagger', 'bronze_sword', 'bronze_mace', 'bronze_spear', 'iron_mace', 'iron_spear', 'steel_dagger', 'silver_dagger', 'steel_longsword',
			'silver_sword', 'battle_axe', 'war_hammer', 'halberd', 'mithril_dagger', 'mithril_sword', 'adamantine_greatsword', 'adamantine_axe',
			'adamantine_maul', 'mithril_spear', 'longbow', 'crossbow', 'composite_bow', 'heavy_crossbow', 'mithril_longbow', 'iron_arrows', 'steel_arrows',
			'silver_arrows', 'bolts', 'steel_bolts', 'javelins', 'throwing_axes', 'gambeson', 'padded_hood', 'hardened_leather_cuirass', 'bronze_helm',
			'chain_coif', 'chain_leggings', 'brigandine', 'steel_helm', 'steel_gauntlets', 'steel_greaves', 'plate_armor', 'mithril_shirt', 'orichalcum_circlet',
			'orichalcum_robe', 'adamantine_plate', 'adamantine_helm', 'buckler', 'kite_shield', 'pavise', 'adamantine_shield',
		]);
		expect(Object.isFrozen(RegistroDeRecetas.obtener('torch').componentes[1])).toBe(true);
		expect(RegistroDeRecetas.existe('campfire')).toBe(true);
		expect(() => RegistroDeRecetas.obtener('nada')).toThrow('Receta desconocida: nada');
	});

	test('una receta válida | carga', () => {
		expect(() => cargarCon(RECETA)).not.toThrow();
		expect(cargarCon(RECETA).recetas).toContainEqual(RECETA);
	});

	test.each([
		['un resultado que no existe', { resultado: { id: 'espada_de_luz' } }, /recetas\.json: cosa_hecha: resultado\.id: no existe: espada_de_luz/],
		['un resultado que es un actor', { resultado: { id: 'goblin' } }, /cosa_hecha: resultado\.id: goblin no es un item, una feature ni un terreno/],
		['un componente que es un terreno', { componentes: [[{ id: 'stone' }, { id: 'dirt_wall' }]] }, /cosa_hecha: componentes\.0\.1\.id: dirt_wall no es un item/],
		['un componente abstracto', { componentes: [[{ id: 'corpse' }]] }, /cosa_hecha: componentes\.0\.0\.id: corpse es abstracta/],
		['una feature cercana que no existe', { cerca: ['forja_magica'] }, /cosa_hecha: cerca\.0: no existe: forja_magica/],
		['una feature cercana que es un item', { cerca: ['stone'] }, /cosa_hecha: cerca\.0: stone no es una feature/],
		['una skill que no es de crafteo', { skill: 'gathering' }, /cosa_hecha: skill: gathering no es una skill de crafteo/],
		['una skill que no existe', { skill: 'alquimia' }, /cosa_hecha: skill: no existe la skill: alquimia/],
		['un nivel sin skill', { nivel: 1 }, /cosa_hecha: nivel: pide una skill/],
		['sin componentes', { componentes: [] }, /cosa_hecha: componentes: tiene que gastar algo/],
		['un componente sin alternativas', { componentes: [[]] }, /cosa_hecha: componentes\.0: cada componente tiene que tener al menos una alternativa/],
		['una categoría desconocida', { categoria: 'magia' }, /cosa_hecha: categoria: categoría desconocida: magia/],
		['una cualidad desconocida', { herramientas: [{ cualidad: 'SERRAR' }] }, /cosa_hecha: herramientas\.0\.cualidad/],
		['un tiempo de 0', { tiempo: 0 }, /cosa_hecha: tiempo/],
		['un campo desconocido', { tiempoo: 5 }, /cosa_hecha/],
	])('una receta con %s | no carga y el error lo dice', (_caso, campos, error) => {
		expect(() => cargarCon({ ...RECETA, ...campos })).toThrow(error);
	});

	test('una receta que da 5 de un item no apilable | no carga', () => {
		expect(() => cargarCon({ ...RECETA, resultado: { id: 'stone_knife', cantidad: 5 } }))
			.toThrow(/cosa_hecha: resultado\.cantidad: stone_knife no es apilable/);
	});

	test('una receta que da 2 muros de madera | no carga: un terreno sale de a uno (COND-1)', () => {
		expect(() => cargarCon({ ...RECETA, resultado: { id: 'wooden_wall', cantidad: 2 } }))
			.toThrow(/cosa_hecha: resultado\.cantidad: wooden_wall es un terreno/);
	});

	test('una receta que da 2 fogatas | no carga: una feature sale de a una', () => {
		expect(() => cargarCon({ ...RECETA, resultado: { id: 'campfire', cantidad: 2 } }))
			.toThrow(/cosa_hecha: resultado\.cantidad: campfire es una feature/);
	});

	test('dos recetas con el mismo id | no cargan', () => {
		const archivos = ARCHIVOS_DE_DATOS.filter(({ ruta }) => ruta !== 'recetas.json');

		expect(() => cargarDefiniciones([...archivos, { ruta: 'recetas.json', datos: [RECETA, RECETA] }])).toThrow(/cosa_hecha: id repetido/);
	});

	test('cada receta da un item, una feature o un terreno, y gasta items', () => {
		RegistroDeRecetas.todas().forEach((receta) => {
			expect([Tipo.ITEM, Tipo.FEATURE, Tipo.TERRENO]).toContain(Definiciones.obtener(receta.resultado.id).tipo);
			receta.componentes.flat().forEach(({ id }) => expect(Definiciones.obtener(id).tipo).toBe(Tipo.ITEM));
		});
	});

});

describe('las skills de crafteo y el ritmo (RCD-3, RCD-4, CRC-1)', () => {

	test.each([
		['woodworking', 'woodworking'],
		['tailoring', 'tailoring'],
		['cooking', 'cooking'],
		['herbalism', 'herbalism'],
	])('%s | es de crafteo, se llama %s y suma 10 al ritmo de crafteo por nivel', (id, nombre) => {
		const skill = RegistroDeSkills.obtener(id);

		expect(skill).toMatchObject({ nombre, aplica: 'crafteo', porNivel: [{ stat: 'ritmoDeCrafteo', valor: 10 }] });
	});

	test('el ritmo de crafteo | es 100 sin práctica', () => {
		const jugador = EntidadFactory.crearEntidad('player');

		expect(Stats.valor(jugador, 'ritmoDeCrafteo')).toBe(100);
	});

	test('con carpintería en el nivel 2 | es 120 en una receta de carpintería y 100 en una de cocina o fuera de una receta', () => {
		const jugador = EntidadFactory.crearEntidad('player');
		jugador.skills = { woodworking: experienciaParaNivel(2) };

		expect(Stats.valor(vistaDelCrafteo(jugador, RegistroDeRecetas.obtener('stone_axe')), 'ritmoDeCrafteo')).toBe(120);
		expect(Stats.valor(vistaDelCrafteo(jugador, RegistroDeRecetas.obtener('piece_of_roasted_meat')), 'ritmoDeCrafteo')).toBe(100);
		expect(Stats.valor(vistaDelCrafteo(jugador, RegistroDeRecetas.obtener('campfire')), 'ritmoDeCrafteo')).toBe(100);
		expect(Stats.valor(jugador, 'ritmoDeCrafteo')).toBe(100);
	});

});

describe('el contenido (CRC-2, CRC-3)', () => {

	test('lo que da el claro inicial | alcanza para el cuchillo de piedra y, con él, para el hacha de piedra', () => {
		// En el claro hay piedras sueltas, ramas (un item), pasto y un hacha (que corta el pasto: fibra).
		const da = (id: string): string[] => Definiciones.obtener(id).recoleccion.da.map((item: { id: string }) => item.id);
		const pasto = Definiciones.obtener('grass_floor').recoleccion;
		expect(da('loose_stones')).toContain('stone');
		expect(da('grass_floor')).toContain('plant_fiber');
		expect(Definiciones.obtener('axe').cualidades[pasto.herramienta.cualidad]).toBeGreaterThanOrEqual(pasto.herramienta.nivel);

		const materiales = new Set(['stone', 'branch', 'plant_fiber']);
		['stone_knife', 'stone_axe'].forEach((id) => {
			const receta = RegistroDeRecetas.obtener(id);
			receta.componentes.forEach((alternativas) => expect(alternativas.some((alternativa) => materiales.has(alternativa.id))).toBe(true));
			expect(receta.nivel ?? 0).toBe(0);
		});
		expect(RegistroDeRecetas.obtener('stone_knife').herramientas).toBeUndefined();
		expect(RegistroDeRecetas.obtener('stone_axe').herramientas).toEqual([{ cualidad: 'CORTAR' }]);
		expect(Definiciones.obtener('stone_knife').cualidades.CORTAR).toBe(1);
	});

	test('cada categoría tiene al menos una receta', () => {
		CATEGORIAS_DE_RECETAS.forEach((categoria) => {
			expect(RegistroDeRecetas.todas().some((receta) => receta.categoria === categoria)).toBe(true);
		});
	});

	test('cada skill de crafteo tiene al menos una receta', () => {
		RegistroDeSkills.todas().filter(({ aplica }) => aplica === 'crafteo').forEach(({ id }) => {
			expect(RegistroDeRecetas.todas().some((receta) => receta.skill === id)).toBe(true);
		});
	});

	test('las herramientas de piedra | cortan, el cuchillo carnea y el hacha de piedra tala peor que el hacha', () => {
		expect(Definiciones.obtener('stone_knife').cualidades).toEqual({ CORTAR: 1, CARNEAR: 1 });
		expect(Definiciones.obtener('stone_axe').cualidades).toEqual({ TALAR: 1, CORTAR: 1 });
		expect(Definiciones.obtener('axe').cualidades.TALAR).toBeGreaterThan(Definiciones.obtener('stone_axe').cualidades.TALAR);
	});

	test('la carne asada | quita más hambre que la cruda y tarda más en pudrirse', () => {
		const asada = Definiciones.obtener('piece_of_roasted_meat');
		const cruda = Definiciones.obtener('chunk_of_raw_meat');

		expect(asada.usoComp.alivia.hunger).toBeGreaterThan(cruda.usoComp.alivia.hunger);
		expect(asada.perecedero).toBeGreaterThan(cruda.perecedero);
	});

	test('la cataplasma | quita el sangrado, la herida y la infección, aplica regeneración y deja la parte tratada', () => {
		const { usoComp } = Definiciones.obtener('yarrow_poultice');

		expect(usoComp.quitaEfectos).toEqual(expect.arrayContaining(['bleeding', 'wounded', 'infected']));
		expect(usoComp.efectos).toEqual(['regenerating', 'tended']);
	});

	test('el arco y la armadura de cuero | piden nivel 1 de su skill', () => {
		expect(RegistroDeRecetas.obtener('short_bow')).toMatchObject({ skill: 'woodworking', nivel: 1 });
		expect(RegistroDeRecetas.obtener('leather_armor')).toMatchObject({ skill: 'tailoring', nivel: 1 });
	});

	test('las flechas | salen de a 5', () => {
		expect(RegistroDeRecetas.obtener('arrows').resultado).toEqual({ id: 'arrow', cantidad: 5 });
	});

});
