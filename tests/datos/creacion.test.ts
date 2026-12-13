import { cargarDefiniciones } from '../../src/datos/cargarDefiniciones';
import { ARCHIVOS_DE_DATOS } from '../../src/datos/index';
import Definiciones from '../../src/entidades/Definiciones';
import { RegistroDePersonajes } from '../../src/entidades/creacion/RegistroDePersonajes';
import { RegistroDeTrasfondos } from '../../src/entidades/trasfondos/RegistroDeTrasfondos';

/** Los datos de la creación de personaje: trasfondos, personajes armados y nombres de las razas (spec `specs/archivo/creacion-de-personaje.md`, punto 1). */

const CAZADOR = {
	id: 'cazador',
	nombre: 'hunter',
	descripcion: 'You hunt.',
	items: [{ id: 'flecha', cantidad: 20 }, 'cuchillo_piedra'],
	equipo: ['arco_corto'],
	skills: { arcos: 1 },
	recetas: ['flechas'],
};

const SOLDADO = {
	id: 'soldado',
	nombre: 'soldier',
	descripcion: 'Fights.',
	raza: 'humano',
	trasfondo: 'cazador',
	atributos: { STR: 2 },
	traits: ['robusto'],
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
		['un item que no existe', { items: ['espada_de_fuego'] }, /trasfondos\.json: cazador: items\.0: .*espada_de_fuego/],
		['algo que no es un item', { items: ['goblin'] }, /trasfondos\.json: cazador: items\.0: goblin no es un item/],
		['un item no apilable con cantidad', { items: [{ id: 'cuchillo_piedra', cantidad: 2 }] }, /items\.0\.cantidad: cuchillo_piedra no es apilable/],
		['un equipo que no se equipa', { equipo: ['pan'] }, /equipo\.0: pan no se puede equipar/],
		['dos que comparten ranura', { equipo: ['arco_corto', 'espada_corta'] }, /equipo\.1: espada_corta y arco_corto ocupan la misma ranura/],
		['una skill que no existe', { skills: { magia: 1 } }, /skills\.magia: .*magia/],
		['un nivel de skill fuera de rango', { skills: { arcos: 11 } }, /skills\.arcos/],
		['una receta que no existe', { recetas: ['pocion'] }, /recetas\.0: .*pocion/],
		['un campo desconocido', { conjuros: ['luz'] }, /cazador: .*conjuros/],
		['un hechizo que no existe', { hechizos: ['luzz'] }, /cazador: hechizos\.0: .*luzz/],
	])('%s | no carga y el error nombra el archivo, el id y el campo', (_, cambio, error) => {
		expect(() => cargar([{ ...CAZADOR, ...cambio }])).toThrow(error);
	});

	test('un id repetido | no carga', () => {
		expect(() => cargar([CAZADOR, CAZADOR])).toThrow(/cazador: id repetido/);
	});

});

describe('personajes.json (CRD-3)', () => {

	test('un personaje válido | lo devuelve', () => {
		expect(cargar([CAZADOR], [SOLDADO]).personajes).toEqual([SOLDADO]);
	});

	test.each([
		['una raza que no existe', { raza: 'orco' }, /personajes\.json: soldado: raza: .*orco/],
		['un trasfondo que no existe', { trasfondo: 'pirata' }, /personajes\.json: soldado: trasfondo: .*pirata/],
		['un trait que no existe', { traits: ['dragon'] }, /personajes\.json: soldado: traits\.0: .*dragon/],
		['un atributo desconocido', { atributos: { LUCK: 1 } }, /soldado: atributos/],
		['un atributo en 0', { atributos: { STR: 0 } }, /soldado: atributos\.STR/],
	])('%s | no carga y el error nombra el archivo, el id y el campo', (_, cambio, error) => {
		expect(() => cargar([CAZADOR], [{ ...SOLDADO, ...cambio }])).toThrow(error);
	});

	test('dos recomendados | no carga', () => {
		expect(() => cargar([CAZADOR], [SOLDADO, { ...SOLDADO, id: 'otro' }])).toThrow(/más de un personaje recomendado/);
	});

});

describe('los nombres de las razas (CRD-4)', () => {

	const HUMANO = { id: 'humano', nombre: 'human', descripcion: 'Folk.' };

	test.each([
		['vacío', ' '],
		['de más de 20 caracteres', 'Aldricmiraelenabrams'.padEnd(21, 'x')],
	])('un nombre %s | no carga', (_, nombre) => {
		expect(() => cargar([CAZADOR], [], [{ ...HUMANO, nombres: [nombre] }])).toThrow(/razas\.json: humano: nombres\.0/);
	});

});

describe('los registros (CRD-5)', () => {

	beforeAll(() => {
		Definiciones.recargar();
	});

	test('los trasfondos y los personajes de los datos | en orden, con errores claros', () => {
		expect(RegistroDeTrasfondos.todos().map(({ id }) => id)).toEqual(['vagabundo', 'cazador', 'herrero', 'acolito', 'desertor', 'aprendiz']);
		expect(RegistroDePersonajes.todos().map(({ id }) => id)).toEqual(['soldado', 'cazador', 'herrero', 'curandero']);
		expect(() => RegistroDeTrasfondos.obtener('pirata')).toThrow('Trasfondo desconocido: pirata');
		expect(() => RegistroDePersonajes.obtener('pirata')).toThrow('Personaje desconocido: pirata');
	});

});
