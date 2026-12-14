import { cargarDefiniciones } from '../../src/datos/cargarDefiniciones';
import { ARCHIVOS_DE_DATOS } from '../../src/datos/index';
import Definiciones from '../../src/entidades/Definiciones';
import { RegistroDeRazas } from '../../src/entidades/razas/RegistroDeRazas';

/** Los datos de las razas (spec `specs/archivo/razas.md`, puntos 1 y 4). */

const ENANO = {
	id: 'enano',
	nombre: 'dwarf',
	descripcion: 'Stout people.',
	modificadores: [{ stat: 'CON', tipo: 'suma', valor: 2 }],
	skills: { herreria: 1 },
	necesidades: { hambre: 1.5 },
	relaciones: { goblins: -50 },
};

/**
 * Todos los datos del juego, con estas razas en lugar de las de `razas.json` y sin traits (los del juego nombran razas que
 * estas pruebas no tienen: ver `tests/datos/traits.test.ts`).
 */
function cargar(razas: unknown[]): ReturnType<typeof cargarDefiniciones> {
	return cargarDefiniciones([
		...ARCHIVOS_DE_DATOS.filter(({ ruta }) => ruta !== 'razas.json' && ruta !== 'traits.json' && ruta !== 'personajes.json'),
		{ ruta: 'razas.json', datos: razas },
		{ ruta: 'traits.json', datos: [] },
		// Los personajes armados nombran razas y traits de los archivos.
		{ ruta: 'personajes.json', datos: [] },
	]);
}

describe('razas.json (RAD-1, RAD-2)', () => {

	test('una raza válida | la devuelve', () => {
		const { razas } = cargar([ENANO]);

		expect(razas).toEqual([ENANO]);
	});

	test('solo con id, nombre y descripción | la acepta', () => {
		const { razas } = cargar([{ id: 'humano', nombre: 'human', descripcion: 'Folk.' }]);

		expect(razas.map(({ id }) => id)).toEqual(['humano']);
	});

	test.each([
		['un stat desconocido', { modificadores: [{ stat: 'suerte', tipo: 'suma', valor: 1 }] }, /modificadores\.0\.stat/],
		['un tipo desconocido', { modificadores: [{ stat: 'CON', tipo: 'resta', valor: 1 }] }, /modificadores\.0\.tipo/],
		['un valor 0', { modificadores: [{ stat: 'CON', tipo: 'suma', valor: 0 }] }, /modificadores\.0\.valor/],
		['un multiplicador 0', { modificadores: [{ stat: 'CON', tipo: 'multiplicador', valor: 0 }] }, /modificadores\.0\.valor/],
		['un nivel 0', { skills: { herreria: 0 } }, /skills\.herreria/],
		['un nivel mayor que el máximo', { skills: { herreria: 11 } }, /skills\.herreria/],
		['un nivel con decimales', { skills: { herreria: 1.5 } }, /skills\.herreria/],
		['una skill que no existe', { skills: { magia: 1 } }, /skills\.magia: .*magia/],
		['una necesidad que no existe', { necesidades: { aburrimiento: 1 } }, /necesidades\.aburrimiento: .*aburrimiento/],
		['un factor negativo', { necesidades: { hambre: -1 } }, /necesidades\.hambre/],
		['una facción que no existe', { relaciones: { orcos: -50 } }, /relaciones\.orcos: .*orcos/],
		['una relación que no es un número', { relaciones: { goblins: 'amistosa' } }, /relaciones\.goblins/],
		['una relación fuera de rango', { relaciones: { goblins: 150 } }, /relaciones\.goblins/],
		['un campo desconocido', { velocidad: 120 }, /enano: /],
		['una descripción vacía', { descripcion: ' ' }, /descripcion/],
	])('%s | error de carga con el archivo, el id y el campo', (_caso, cambio, campo) => {
		const rara = { ...ENANO, ...cambio };

		expect(() => cargar([rara])).toThrow(/razas\.json: enano: /);
		expect(() => cargar([rara])).toThrow(campo);
	});

	test('un id repetido | error que lo nombra', () => {
		expect(() => cargar([ENANO, ENANO])).toThrow(/enano: id repetido/);
	});

});

describe('el registro (RAD-3)', () => {

	beforeAll(() => Definiciones.recargar());

	test('las razas del juego | están cargadas, en orden', () => {
		expect(RegistroDeRazas.todas().map(({ id }) => id)).toEqual(['humano', 'enano', 'elfo', 'semielfo']);
		expect(RegistroDeRazas.obtener('enano').nombre).toBe('dwarf');
		expect(RegistroDeRazas.existe('enano')).toBe(true);
	});

	test('una que no existe | obtener lanza un error que la nombra', () => {
		expect(() => RegistroDeRazas.obtener('dragon')).toThrow('Raza desconocida: dragon');
		expect(RegistroDeRazas.existe('dragon')).toBe(false);
	});

});

describe('el contenido (RAC-1)', () => {

	test('los datos del juego | cargan, con las cuatro razas', () => {
		const { razas } = cargarDefiniciones(ARCHIVOS_DE_DATOS);

		expect(razas.map(({ id, nombre }) => [id, nombre])).toEqual([
			['humano', 'human'], ['enano', 'dwarf'], ['elfo', 'elf'], ['semielfo', 'half-elf'],
		]);
	});

});
