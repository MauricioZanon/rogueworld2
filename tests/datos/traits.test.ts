import { cargarDefiniciones } from '../../src/datos/cargarDefiniciones';
import { ARCHIVOS_DE_DATOS } from '../../src/datos/index';
import Definiciones from '../../src/entidades/Definiciones';
import { RegistroDeRazas } from '../../src/entidades/razas/RegistroDeRazas';
import { RegistroDeTraits } from '../../src/entidades/traits/RegistroDeTraits';

/** Los datos de los traits y los traits innatos de las razas (spec `specs/archivo/traits.md`, puntos 1 y 4). */

const MIOPE = {
	id: 'miope',
	nombre: 'near-sighted',
	descripcion: 'You can\'t see far.',
	costo: -1,
	modificadores: [{ stat: 'rangoVision', tipo: 'suma', valor: -6 }],
	necesidades: { hambre: 1.5 },
	quitaFlags: ['LEE'],
	agregaFlags: ['ABRE_PUERTAS'],
	excluye: ['ojo'],
	excluyeRazas: ['semielfo'],
};

const OJO = { id: 'ojo', nombre: 'hawk eye', descripcion: 'You see far.', costo: 1, razas: ['humano', 'enano'] };

const HUMANO = { id: 'humano', nombre: 'human', descripcion: 'Folk.' };
const SEMIELFO = { id: 'semielfo', nombre: 'half-elf', descripcion: 'Both.' };
const ENANO = { id: 'enano', nombre: 'dwarf', descripcion: 'Stout.' };

/** Todos los datos del juego, con estos traits y estas razas en lugar de los de los archivos. */
function cargar(traits: unknown[], razas: unknown[] = [HUMANO, SEMIELFO, ENANO]): ReturnType<typeof cargarDefiniciones> {
	return cargarDefiniciones([
		...ARCHIVOS_DE_DATOS.filter(({ ruta }) => ruta !== 'traits.json' && ruta !== 'razas.json' && ruta !== 'personajes.json'),
		{ ruta: 'traits.json', datos: traits },
		{ ruta: 'razas.json', datos: razas },
		// Los personajes armados nombran razas y traits de los archivos.
		{ ruta: 'personajes.json', datos: [] },
	]);
}

describe('traits.json (TRD-1, TRD-3)', () => {

	test('un trait válido | lo devuelve', () => {
		const { traits } = cargar([MIOPE, OJO]);

		expect(traits).toEqual([MIOPE, OJO]);
	});

	test('solo con id, nombre, descripción y costo | lo acepta', () => {
		const { traits } = cargar([{ id: 'raro', nombre: 'odd', descripcion: 'Odd.', costo: 1 }]);

		expect(traits.map(({ id }) => id)).toEqual(['raro']);
	});

	test.each([
		['un costo 0', { costo: 0 }, /costo/],
		['un costo con decimales', { costo: 1.5 }, /costo/],
		['sin costo', { costo: undefined }, /costo/],
		['un stat desconocido', { modificadores: [{ stat: 'suerte', tipo: 'suma', valor: 1 }] }, /modificadores\.0\.stat/],
		['un modificador de valor 0', { modificadores: [{ stat: 'CON', tipo: 'suma', valor: 0 }] }, /modificadores\.0\.valor/],
		['un flag desconocido', { quitaFlags: ['VOLAR'] }, /quitaFlags\.0/],
		['una necesidad que no existe', { necesidades: { aburrimiento: 1 } }, /necesidades\.aburrimiento: .*aburrimiento/],
		['un factor negativo', { necesidades: { hambre: -1 } }, /necesidades\.hambre/],
		['un trait excluido que no existe', { excluye: ['dragon'] }, /excluye\.dragon: .*dragon/],
		['excluirse a sí mismo', { excluye: ['miope'] }, /excluye\.miope/],
		['una raza que no existe', { razas: ['orco'] }, /razas\.orco: .*orco/],
		['una raza excluida que no existe', { excluyeRazas: ['orco'] }, /excluyeRazas\.orco: .*orco/],
		['un campo desconocido', { velocidad: 120 }, /miope: /],
		['una descripción vacía', { descripcion: ' ' }, /descripcion/],
	])('%s | error de carga con el archivo, el id y el campo', (_caso, cambio, campo) => {
		const raro = { ...MIOPE, ...cambio };

		expect(() => cargar([raro, OJO])).toThrow(/traits\.json: miope: /);
		expect(() => cargar([raro, OJO])).toThrow(campo);
	});

	test('un id repetido | error que lo nombra', () => {
		expect(() => cargar([MIOPE, MIOPE, OJO])).toThrow(/miope: id repetido/);
	});

});

describe('los traits innatos de las razas (TRD-2, TRD-3)', () => {

	test('una raza con un trait innato | lo devuelve', () => {
		const { razas } = cargar([MIOPE, OJO], [HUMANO, SEMIELFO, { ...ENANO, traits: ['ojo'] }]);

		expect(razas[2].traits).toEqual(['ojo']);
	});

	test('un trait innato que no existe | error que lo nombra', () => {
		expect(() => cargar([MIOPE, OJO], [HUMANO, SEMIELFO, { ...ENANO, traits: ['dragon'] }])).toThrow(/razas\.json: enano: traits\.dragon: .*dragon/);
	});

	test('un trait que la raza no puede tener (solo para otras) | error', () => {
		expect(() => cargar([MIOPE, OJO], [HUMANO, { ...SEMIELFO, traits: ['ojo'] }, ENANO])).toThrow(/razas\.json: semielfo: traits\.ojo/);
	});

	test('un trait que excluye a la raza | error', () => {
		expect(() => cargar([MIOPE, OJO], [HUMANO, { ...SEMIELFO, traits: ['miope'] }, ENANO])).toThrow(/razas\.json: semielfo: traits\.miope/);
	});

	test('dos innatos que se excluyen | error', () => {
		expect(() => cargar([{ ...MIOPE, excluyeRazas: [] }, OJO], [{ ...HUMANO, traits: ['miope', 'ojo'] }, SEMIELFO, ENANO]))
			.toThrow(/razas\.json: humano: traits\.ojo/);
	});

});

describe('el registro (TRD-4)', () => {

	beforeAll(() => Definiciones.recargar());

	test('los traits del juego | están cargados, en orden', () => {
		expect(RegistroDeTraits.todos()[0].id).toBe('robusto');
		expect(RegistroDeTraits.obtener('miope').nombre).toBe('near-sighted');
		expect(RegistroDeTraits.existe('miope')).toBe(true);
	});

	test('uno que no existe | obtener lanza un error que lo nombra', () => {
		expect(() => RegistroDeTraits.obtener('dragon')).toThrow('Trait desconocido: dragon');
		expect(RegistroDeTraits.existe('dragon')).toBe(false);
	});

});

describe('el contenido (TRC-1, TRC-2)', () => {

	test('los datos del juego | cargan, con los traits de la spec', () => {
		const { traits } = cargarDefiniciones(ARCHIVOS_DE_DATOS);

		expect(traits.map(({ id, nombre, costo }) => [id, nombre, costo])).toEqual([
			['robusto', 'robust', 2],
			['ojo_de_halcon', 'hawk eye', 1],
			['pies_ligeros', 'light-footed', 1],
			['vision_en_la_oscuridad', 'dark sight', 3],
			['aprende_rapido', 'quick learner', 2],
			['dedos_habiles', 'nimble fingers', 1],
			['recolector', 'forager', 1],
			['sueno_liviano', 'light sleeper', 1],
			['piel_gruesa', 'thick skin', 2],
			['sangre_de_forja', 'forge-blooded', 1],
			['nadador', 'swimmer', 1],
			['fragil', 'frail', -2],
			['miope', 'near-sighted', -1],
			['torpe', 'clumsy', -2],
			['metabolismo_rapido', 'fast metabolism', -1],
			['analfabeto', 'illiterate', -1],
			['sueno_pesado', 'heavy sleeper', -1],
		]);
	});

	test('el enano | tiene la visión en la oscuridad como trait innato, no como modificador', () => {
		Definiciones.recargar();
		const enano = RegistroDeRazas.obtener('enano');

		expect(enano.traits).toEqual(['vision_en_la_oscuridad']);
		expect(enano.modificadores.some(({ stat }) => stat === 'visionEnLaOscuridad')).toBe(false);
	});

});
