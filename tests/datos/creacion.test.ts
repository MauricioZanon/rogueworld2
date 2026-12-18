import { cargarDefiniciones } from '../../src/datos/cargarDefiniciones';
import { ARCHIVOS_DE_DATOS } from '../../src/datos/index';
import Definiciones from '../../src/entidades/Definiciones';
import { RegistroDePersonajes } from '../../src/entidades/creacion/RegistroDePersonajes';
import { RegistroDeTrasfondos } from '../../src/entidades/trasfondos/RegistroDeTrasfondos';

/** Los datos de la creación de personaje: trasfondos, personajes armados y nombres de las razas (spec `specs/archivo/28-creacion-de-personaje.md`, punto 1). */

const CAZADOR = {
	id: 'hunter',
	nombre: 'hunter',
	descripcion: 'You hunt.',
	items: [{ id: 'arrow', cantidad: 20 }, 'stone_knife'],
	equipo: ['short_bow'],
	skills: { bows: 1 },
	recetas: ['arrows'],
};

const SOLDADO = {
	id: 'soldier',
	nombre: 'soldier',
	descripcion: 'Fights.',
	raza: 'human',
	trasfondo: 'hunter',
	atributos: { STR: 2 },
	traits: ['robust'],
	recomendado: true,
};

/** Todos los datos del juego, con estos trasfondos y personajes en lugar de los de los archivos (y, si se dan, estas razas). */
function cargar(trasfondos: unknown[], personajes: unknown[] = [], razas?: unknown[]): ReturnType<typeof cargarDefiniciones> {
	const reemplazados = ['trasfondos.json', 'personajes.json', ...(razas ? ['razas.json'] : [])];
	return cargarDefiniciones([
		...ARCHIVOS_DE_DATOS.filter(({ ruta }) => !reemplazados.includes(ruta)),
		{ ruta: 'trasfondos.json', datos: trasfondos },
		{ ruta: 'personajes.json', datos: personajes },
		...(razas ? [{ ruta: 'razas.json', datos: razas }] : []),
	]);
}

describe('trasfondos.json (CRD-1, CRD-2)', () => {

	test('un trasfondo válido | lo devuelve', () => {
		expect(cargar([CAZADOR]).trasfondos).toEqual([CAZADOR]);
	});

	test('solo con id, nombre y descripción | lo acepta', () => {
		expect(cargar([{ id: 'nadie', nombre: 'nobody', descripcion: 'Nothing.' }]).trasfondos.map(({ id }) => id)).toEqual(['nadie']);
	});

	test.each([
		['un item que no existe', { items: ['espada_de_fuego'] }, /trasfondos\.json: hunter: items\.0: .*espada_de_fuego/],
		['algo que no es un item', { items: ['goblin'] }, /trasfondos\.json: hunter: items\.0: goblin no es un item/],
		['un item no apilable con cantidad', { items: [{ id: 'stone_knife', cantidad: 2 }] }, /items\.0\.cantidad: stone_knife no es apilable/],
		['un equipo que no se equipa', { equipo: ['bread'] }, /equipo\.0: bread no se puede equipar/],
		['dos que comparten ranura', { equipo: ['short_bow', 'short_sword'] }, /equipo\.1: short_sword y short_bow ocupan la misma ranura/],
		['una skill que no existe', { skills: { magia: 1 } }, /skills\.magia: .*magia/],
		['un nivel de skill fuera de rango', { skills: { bows: 11 } }, /skills\.bows/],
		['una receta que no existe', { recetas: ['pocion'] }, /recetas\.0: .*pocion/],
		['un campo desconocido', { conjuros: ['light'] }, /hunter: .*conjuros/],
		['un hechizo que no existe', { hechizos: ['luzz'] }, /hunter: hechizos\.0: .*luzz/],
	])('%s | no carga y el error nombra el archivo, el id y el campo', (_, cambio, error) => {
		expect(() => cargar([{ ...CAZADOR, ...cambio }])).toThrow(error);
	});

	test('un id repetido | no carga', () => {
		expect(() => cargar([CAZADOR, CAZADOR])).toThrow(/hunter: id repetido/);
	});

});

describe('personajes.json (CRD-3)', () => {

	test('un personaje válido | lo devuelve', () => {
		expect(cargar([CAZADOR], [SOLDADO]).personajes).toEqual([SOLDADO]);
	});

	test.each([
		['una raza que no existe', { raza: 'orco' }, /personajes\.json: soldier: raza: .*orco/],
		['un trasfondo que no existe', { trasfondo: 'pirata' }, /personajes\.json: soldier: trasfondo: .*pirata/],
		['un trait que no existe', { traits: ['dragon'] }, /personajes\.json: soldier: traits\.0: .*dragon/],
		['un atributo desconocido', { atributos: { LUCK: 1 } }, /soldier: atributos/],
		['un atributo en 0', { atributos: { STR: 0 } }, /soldier: atributos\.STR/],
	])('%s | no carga y el error nombra el archivo, el id y el campo', (_, cambio, error) => {
		expect(() => cargar([CAZADOR], [{ ...SOLDADO, ...cambio }])).toThrow(error);
	});

	test('dos recomendados | no carga', () => {
		expect(() => cargar([CAZADOR], [SOLDADO, { ...SOLDADO, id: 'otro' }])).toThrow(/más de un personaje recomendado/);
	});

});

describe('los nombres de las razas (CRD-4)', () => {

	const HUMANO = { id: 'human', nombre: 'human', descripcion: 'Folk.' };

	test.each([
		['vacío', ' '],
		['de más de 20 caracteres', 'Aldricmiraelenabrams'.padEnd(21, 'x')],
	])('un nombre %s | no carga', (_, nombre) => {
		expect(() => cargar([CAZADOR], [], [{ ...HUMANO, nombres: [nombre] }])).toThrow(/razas\.json: human: nombres\.0/);
	});

});

describe('los registros (CRD-5)', () => {

	beforeAll(() => {
		Definiciones.recargar();
	});

	test('los trasfondos y los personajes de los datos | en orden, con errores claros', () => {
		expect(RegistroDeTrasfondos.todos().map(({ id }) => id)).toEqual(['wanderer', 'hunter', 'smith', 'acolyte', 'deserter', 'apprentice']);
		expect(RegistroDePersonajes.todos().map(({ id }) => id)).toEqual(['soldier', 'hunter', 'smith', 'healer']);
		expect(() => RegistroDeTrasfondos.obtener('pirata')).toThrow('Trasfondo desconocido: pirata');
		expect(() => RegistroDePersonajes.obtener('pirata')).toThrow('Personaje desconocido: pirata');
	});

});
