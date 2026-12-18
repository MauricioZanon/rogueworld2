import { cargarDefiniciones } from '../../src/datos/cargarDefiniciones';
import { ARCHIVOS_DE_DATOS } from '../../src/datos/index';
import Definiciones from '../../src/entidades/Definiciones';
import { RegistroDeRazas } from '../../src/entidades/razas/RegistroDeRazas';
import { RegistroDeTraits } from '../../src/entidades/traits/RegistroDeTraits';

/** Los datos de los traits y los traits innatos de las razas (spec `specs/archivo/27-traits.md`, puntos 1 y 4). */

const MIOPE = {
	id: 'near_sighted',
	nombre: 'near-sighted',
	descripcion: 'You can\'t see far.',
	costo: -1,
	modificadores: [{ stat: 'rangoVision', tipo: 'suma', valor: -6 }],
	necesidades: { hunger: 1.5 },
	quitaFlags: ['LEE'],
	agregaFlags: ['ABRE_PUERTAS'],
	excluye: ['ojo'],
	excluyeRazas: ['half_elf'],
};

const OJO = { id: 'ojo', nombre: 'hawk eye', descripcion: 'You see far.', costo: 1, razas: ['human', 'dwarf'] };

const HUMANO = { id: 'human', nombre: 'human', descripcion: 'Folk.' };
const SEMIELFO = { id: 'half_elf', nombre: 'half-elf', descripcion: 'Both.' };
const ENANO = { id: 'dwarf', nombre: 'dwarf', descripcion: 'Stout.' };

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
		['un factor negativo', { necesidades: { hunger: -1 } }, /necesidades\.hunger/],
		['un trait excluido que no existe', { excluye: ['dragon'] }, /excluye\.dragon: .*dragon/],
		['excluirse a sí mismo', { excluye: ['near_sighted'] }, /excluye\.near_sighted/],
		['una raza que no existe', { razas: ['orco'] }, /razas\.orco: .*orco/],
		['una raza excluida que no existe', { excluyeRazas: ['orco'] }, /excluyeRazas\.orco: .*orco/],
		['un campo desconocido', { velocidad: 120 }, /near_sighted: /],
		['una descripción vacía', { descripcion: ' ' }, /descripcion/],
	])('%s | error de carga con el archivo, el id y el campo', (_caso, cambio, campo) => {
		const raro = { ...MIOPE, ...cambio };

		expect(() => cargar([raro, OJO])).toThrow(/traits\.json: near_sighted: /);
		expect(() => cargar([raro, OJO])).toThrow(campo);
	});

	test('un id repetido | error que lo nombra', () => {
		expect(() => cargar([MIOPE, MIOPE, OJO])).toThrow(/near_sighted: id repetido/);
	});

});

describe('los traits innatos de las razas (TRD-2, TRD-3)', () => {

	test('una raza con un trait innato | lo devuelve', () => {
		const { razas } = cargar([MIOPE, OJO], [HUMANO, SEMIELFO, { ...ENANO, traits: ['ojo'] }]);

		expect(razas[2].traits).toEqual(['ojo']);
	});

	test('un trait innato que no existe | error que lo nombra', () => {
		expect(() => cargar([MIOPE, OJO], [HUMANO, SEMIELFO, { ...ENANO, traits: ['dragon'] }])).toThrow(/razas\.json: dwarf: traits\.dragon: .*dragon/);
	});

	test('un trait que la raza no puede tener (solo para otras) | error', () => {
		expect(() => cargar([MIOPE, OJO], [HUMANO, { ...SEMIELFO, traits: ['ojo'] }, ENANO])).toThrow(/razas\.json: half_elf: traits\.ojo/);
	});

	test('un trait que excluye a la raza | error', () => {
		expect(() => cargar([MIOPE, OJO], [HUMANO, { ...SEMIELFO, traits: ['near_sighted'] }, ENANO])).toThrow(/razas\.json: half_elf: traits\.near_sighted/);
	});

	test('dos innatos que se excluyen | error', () => {
		expect(() => cargar([{ ...MIOPE, excluyeRazas: [] }, OJO], [{ ...HUMANO, traits: ['near_sighted', 'ojo'] }, SEMIELFO, ENANO]))
			.toThrow(/razas\.json: human: traits\.ojo/);
	});

});

describe('el registro (TRD-4)', () => {

	beforeAll(() => Definiciones.recargar());

	test('los traits del juego | están cargados, en orden', () => {
		expect(RegistroDeTraits.todos()[0].id).toBe('robust');
		expect(RegistroDeTraits.obtener('near_sighted').nombre).toBe('near-sighted');
		expect(RegistroDeTraits.existe('near_sighted')).toBe(true);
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
			['robust', 'robust', 2],
			['hawk_eye', 'hawk eye', 1],
			['light_footed', 'light-footed', 1],
			['dark_sight', 'dark sight', 3],
			['quick_learner', 'quick learner', 2],
			['nimble_fingers', 'nimble fingers', 1],
			['forager', 'forager', 1],
			['light_sleeper', 'light sleeper', 1],
			['thick_skin', 'thick skin', 2],
			['forge_blooded', 'forge-blooded', 1],
			['swimmer', 'swimmer', 1],
			['frail', 'frail', -2],
			['near_sighted', 'near-sighted', -1],
			['clumsy', 'clumsy', -2],
			['fast_metabolism', 'fast metabolism', -1],
			['illiterate', 'illiterate', -1],
			['heavy_sleeper', 'heavy sleeper', -1],
		]);
	});

	test('el enano | tiene la visión en la oscuridad como trait innato, no como modificador', () => {
		Definiciones.recargar();
		const enano = RegistroDeRazas.obtener('dwarf');

		expect(enano.traits).toEqual(['dark_sight']);
		expect(enano.modificadores.some(({ stat }) => stat === 'visionEnLaOscuridad')).toBe(false);
	});

});
