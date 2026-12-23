import Definiciones from '../../src/entidades/Definiciones';
import { Tipo } from '../../src/entidades/Tipos';

// Spec `specs/archivo/25-ayuda-en-el-juego.md`, sección 5 (AYDC-1 a AYDC-3): las descripciones de los datos, para la enciclopedia.

const MAXIMO_DE_LETRAS = 160;

/** Las que tienen que tener descripción: los actores (salvo el jugador), los terrenos y las features que no son abstractos. */
const CON_DESCRIPCION = [Tipo.ACTOR, Tipo.TERRENO, Tipo.FEATURE];

/** Los items cuya entrada deducida no dice qué son (AYDC-2): los materiales, las llaves y los libros. */
const ITEMS_CON_DESCRIPCION = [
	'branch', 'stone', 'log', 'plant_fiber', 'chunk_of_iron_ore', 'iron_ingot', 'nail', 'hide', 'bone',
	'mausoleum_key', 'iron_key',
	'fletchers_handbook', 'herbal', 'leather_armor_pattern', 'tome_of_the_elements', 'book_of_the_mind', 'book_of_stone', 'black_grimoire', 'alchemists_notes',
	// Los metales y los materiales de `specs/archivo/60-materiales-y-equipo.md`.
	'chunk_of_copper_ore', 'chunk_of_tin_ore', 'chunk_of_silver_ore', 'chunk_of_mithril_ore', 'chunk_of_orichalcum_ore', 'chunk_of_adamantine_ore', 'copper_ingot', 'tin_ingot',
	'bronze_ingot', 'silver_ingot', 'steel_ingot', 'mithril_ingot', 'orichalcum_ingot', 'adamantine_ingot', 'charcoal', 'plank', 'bolt_of_cloth', 'tanned_leather', 'sinew', 'antler',
];

describe('las descripciones de los datos', () => {

	/** Todo lo que se lee. */
	const LIBROS = Definiciones.todas().filter((definicion) => definicion.lecturaComp).map(({ id }) => id);

	test('los actores, los terrenos y las features | tienen descripción', () => {
		const sinDescripcion = Definiciones.todas()
			.filter((definicion) => CON_DESCRIPCION.includes(definicion.tipo) && !definicion.flags.has('JUGADOR') && !definicion.descripcion)
			.map((definicion) => definicion.id);

		expect(sinDescripcion).toEqual([]);
	});

	test('los materiales, las llaves y los libros | tienen descripción', () => {
		const sinDescripcion = [...ITEMS_CON_DESCRIPCION, ...LIBROS].filter((id) => !Definiciones.obtener(id).descripcion);

		expect(sinDescripcion).toEqual([]);
	});

	test(`ninguna descripción | pasa de ${ MAXIMO_DE_LETRAS } caracteres`, () => {
		const largas = Definiciones.todas()
			.filter((definicion) => (definicion.descripcion?.length ?? 0) > MAXIMO_DE_LETRAS)
			.map((definicion) => `${ definicion.id } (${ definicion.descripcion.length })`);

		expect(largas).toEqual([]);
	});

	test('cada descripción | es una o dos frases que terminan con punto', () => {
		const malas = Definiciones.todas()
			.filter((definicion) => definicion.descripcion !== undefined)
			.filter(({ descripcion }) => !/^[A-Z].*[.!]$/.test(descripcion) || (descripcion.match(/[.!](\s|$)/g) ?? []).length > 2)
			.map((definicion) => definicion.id);

		expect(malas).toEqual([]);
	});

});
