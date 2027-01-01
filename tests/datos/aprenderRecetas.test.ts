import { cargarDefiniciones } from '../../src/datos/cargarDefiniciones';
import { ARCHIVOS_DE_DATOS, ArchivoDeDatos } from '../../src/datos/index';
import { RegistroDeRecetas } from '../../src/entidades/crafteo/RegistroDeRecetas';
import Definiciones from '../../src/entidades/Definiciones';
import { Tipo } from '../../src/entidades/Tipos';
import { EventManager } from '../../src/utils/event-manager/eventManager';

/** Los datos de aprender recetas (spec `specs/archivo/22-aprender-recetas.md`, puntos 1 y 4). */

const RECETA = {
	id: 'cosa_hecha',
	categoria: 'herramientas',
	resultado: { id: 'stone_knife' },
	componentes: [[{ id: 'stone' }]],
	skill: 'woodworking',
	tiempo: 60,
};

const LIBRO = {
	id: 'libro_de_prueba',
	tipo: 'ITEM',
	nombreComp: { nombre: 'test book' },
	renderComp: { simbolo: '?', colorSimbolo: '#aa8844' },
	peso: 0.5,
	lecturaComp: { recetas: ['arrows'], tiempo: 600 },
};

const LECTOR = {
	id: 'lector_de_prueba',
	tipo: 'ACTOR',
	nombreComp: { nombre: 'reader' },
	renderComp: { simbolo: 'r', colorSimbolo: '#ffffff' },
	recetasIniciales: ['torch'],
};

/** Los datos del juego copiados, con lo de `agregar` al final de cada archivo. */
function cargarCon(agregar: Record<string, Record<string, unknown>[]>): ReturnType<typeof cargarDefiniciones> {
	const archivos = ARCHIVOS_DE_DATOS.map((archivo) => JSON.parse(JSON.stringify(archivo)) as ArchivoDeDatos);
	archivos.forEach((archivo) => {
		if (agregar[archivo.ruta]) (archivo.datos as unknown[]).push(...agregar[archivo.ruta]);
	});
	return cargarDefiniciones(archivos);
}

beforeEach(() => {
	EventManager.reiniciar();
});

describe('los datos (APD-1 a APD-5)', () => {

	test('un actor con recetas iniciales, una receta que se aprende con la práctica y un libro | cargan', () => {
		expect(() => cargarCon({
			'actores.json': [LECTOR],
			'items.json': [LIBRO],
			'recetas.json': [{ ...RECETA, nivel: 1, conPractica: 2 }],
		})).not.toThrow();
	});

	test.each([
		['un actor con una receta inicial que no existe', { 'actores.json': [{ ...LECTOR, recetasIniciales: ['torch', 'sopa'] }] },
			/actores\.json: lector_de_prueba: recetasIniciales\.1: no existe la receta: sopa/],
		['un item que enseña una receta que no existe', { 'items.json': [{ ...LIBRO, lecturaComp: { recetas: ['sopa'], tiempo: 600 } }] },
			/items\.json: libro_de_prueba: lecturaComp\.recetas\.0: no existe la receta: sopa/],
		['un item que no enseña nada', { 'items.json': [{ ...LIBRO, lecturaComp: { recetas: [], tiempo: 600 } }] },
			/items\.json: libro_de_prueba: lecturaComp\.recetas/],
		['un item que se lee en 0 segundos', { 'items.json': [{ ...LIBRO, lecturaComp: { recetas: ['arrows'], tiempo: 0 } }] },
			/items\.json: libro_de_prueba: lecturaComp\.tiempo/],
		['un item que se lee y se usa', { 'items.json': [{ ...LIBRO, usoComp: { verbo: 'usar', curacion: 1 } }] },
			/items\.json: libro_de_prueba: usoComp: .*lecturaComp/],
		['una receta con conPractica sin skill', { 'recetas.json': [{ ...RECETA, skill: undefined, conPractica: 1 }] },
			/recetas\.json: cosa_hecha: conPractica: pide una skill/],
		['una receta con conPractica menor que su nivel', { 'recetas.json': [{ ...RECETA, nivel: 2, conPractica: 1 }] },
			/recetas\.json: cosa_hecha: conPractica: no puede ser menor que el nivel/],
		['una receta con conPractica 0', { 'recetas.json': [{ ...RECETA, conPractica: 0 }] },
			/recetas\.json: cosa_hecha: conPractica/],
	])('%s | no carga y el error lo dice', (_caso, agregar, error) => {
		expect(() => cargarCon(agregar)).toThrow(error);
	});

	test('el flag LEE | existe y lo tiene el jugador', () => {
		expect(Definiciones.obtener('player').flags.has('LEE')).toBe(true);
		expect(Definiciones.obtener('goblin').flags.has('LEE')).toBe(false);
	});

});

describe('el contenido (APC-1 a APC-3)', () => {

	test('el jugador | conoce las recetas básicas', () => {
		expect(Definiciones.obtener('player').recetasIniciales).toEqual([
			'stone_knife', 'stone_axe', 'torch', 'campfire', 'piece_of_roasted_meat',
			// Cocinar y conservar (spec `specs/archivo/55-agricultura-y-conservacion.md`).
			'piece_of_roasted_fish', 'roasted_turnip', 'fried_egg', 'boil_water', 'flour', 'porridge', 'piece_of_smoked_meat', 'batch_of_smoked_meat', 'piece_of_smoked_fish', 'batch_of_smoked_fish',
			'piece_of_dried_meat', 'batch_of_dried_meat', 'bundles_of_hay', 'handful_of_dried_berries', 'batch_of_dried_berries', 'piece_of_salted_meat',
			'bandage', 'splint',
			// Las de construcción y las básicas de herrería (CONC-6, CONC-7 de `specs/archivo/23-construccion-y-muebles.md`).
			'stone_hammer', 'fishing_rod', 'palisade', 'wooden_wall', 'closed_door', 'fence', 'closed_fence_gate',
			// El techo, los muros, las trancas y las trampas (spec `specs/archivo/56-refugio-y-base.md`).
			'door_bar', 'plank_floor', 'roof', 'masonry_wall', 'snare', 'fish_trap', 'spiked_pit',
			'straw_bed', 'workbench', 'furnace', 'fireplace', 'iron_ingot', 'anvil', 'nails',
			// El cofre y la bolsa de fibra (CTX-3 de `specs/archivo/24-contenedores.md`).
			'wooden_chest',
			// La despensa, el sótano y el molino de mano (spec `specs/archivo/55-agricultura-y-conservacion.md`).
			'pantry', 'trough', 'root_cellar', 'quern',
			'fiber_sack',
			// La ropa de abrigo básica (CLIN-5 de `specs/archivo/31-clima-y-temperatura.md`).
			'leather_cap', 'leather_boots',
			// La aguja, para la ropa, y lo que no se aprende practicando porque no pide una skill (spec `specs/archivo/60-materiales-y-equipo.md`).
			'bone_needle', 'planks', 'charcoal_kiln', 'charcoal', 'tanning_rack', 'tanned_leather',
			// Terminar una forja empezada (LPB-2 de `specs/archivo/62-locaciones-por-nivel.md`).
			'finish_forge',
		]);
	});

	test('las flechas, el arco y la armadura de cuero | se aprenden con la práctica', () => {
		expect(RegistroDeRecetas.obtener('arrows')).toMatchObject({ skill: 'woodworking', conPractica: 1 });
		expect(RegistroDeRecetas.obtener('short_bow')).toMatchObject({ skill: 'woodworking', conPractica: 2 });
		expect(RegistroDeRecetas.obtener('leather_armor')).toMatchObject({ skill: 'tailoring', conPractica: 1 });
		expect(RegistroDeRecetas.obtener('yarrow_poultice').conPractica).toBeUndefined();
	});

	test.each([
		['fletchers_handbook', 'fletcher\'s handbook', ['arrows', 'short_bow'], 3600, undefined],
		['herbal', 'herbal', ['yarrow_poultice', 'willow_tea'], 1800, undefined],
		['leather_armor_pattern', 'leather armor pattern', ['leather_armor'], 1200, true],
	])('%s | se llama %s y enseña sus recetas', (id, nombre, recetas, tiempo, soloDibujos) => {
		const item = Definiciones.obtener(id);

		expect(item.tipo).toBe(Tipo.ITEM);
		expect(item.nombreComp.nombre).toBe(nombre);
		expect(item.lecturaComp).toEqual({ recetas, tiempo, ...(soloDibujos ? { soloDibujos } : {}) });
	});

	test('toda receta | se puede aprender: es inicial del jugador, tiene conPractica o la enseña un item', () => {
		const iniciales = Definiciones.obtener('player').recetasIniciales as readonly string[];
		const enLibros = new Set(Definiciones.todas().flatMap((definicion) => definicion.lecturaComp?.recetas ?? []));

		RegistroDeRecetas.todas().forEach((receta) => {
			expect([receta.id, iniciales.includes(receta.id) || receta.conPractica !== undefined || enLibros.has(receta.id)])
				.toEqual([receta.id, true]);
		});
	});

});
