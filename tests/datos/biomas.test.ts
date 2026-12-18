import { cargarDefiniciones } from '../../src/datos/cargarDefiniciones';
import { ARCHIVOS_DE_DATOS } from '../../src/datos/index';
import Definiciones from '../../src/entidades/Definiciones';
import { RegistroDeBiomas } from '../../src/mapa/biomas/RegistroDeBiomas';

/** Los datos de los biomas (spec `specs/archivo/29-biomas.md`, punto 1). */

/** El tiempo de un bioma (CLID-1 de `specs/archivo/31-clima-y-temperatura.md`). */
const TIEMPO = { temperatura: { primavera: 11, verano: 20, otono: 10, invierno: -3 } };

const BOSQUE = {
	id: 'forest',
	nombre: 'forest',
	descripcion: 'Woods.',
	clima: { humedad: { min: 0.5 }, altitud: { min: 0.1, max: 0.9 } },
	terreno: { escala: 1.5, capas: [{ hasta: 0.2, id: 'dirt_floor' }, { id: 'grass_floor' }] },
	recursos: { grass_floor: [{ chance: 0.3, terreno: 'tree' }, { chance: 0.02, feature: 'berry_bush' }] },
	fauna: { chance: 0.4, especies: [{ id: 'deer', peso: 2, cantidad: { min: 2, max: 4 } }, { id: 'rabbit', peso: 1, cantidad: 1 }] },
	tiempo: TIEMPO,
	mapa: { simbolo: '♠', color: '#2e7d32' },
};

const PRADERA = {
	id: 'meadow', nombre: 'meadow', descripcion: 'Grass.', terreno: { capas: [{ id: 'grass_floor' }] }, tiempo: TIEMPO,
	mapa: { simbolo: '"', color: '#8bc34a' },
};

/**
 * Todos los datos del juego, con estos biomas en lugar de los de `biomas.json` y sin locaciones (las del juego nombran
 * biomas que estos datos no tienen).
 */
function cargar(biomas: unknown[]): ReturnType<typeof cargarDefiniciones> {
	return cargarDefiniciones([
		...ARCHIVOS_DE_DATOS.filter(({ ruta }) => ruta !== 'biomas.json' && ruta !== 'locaciones.json'),
		{ ruta: 'biomas.json', datos: biomas },
	]);
}

describe('biomas.json (BIOD-1, BIOD-2)', () => {

	test('biomas válidos | los devuelve en orden', () => {
		const { biomas } = cargar([BOSQUE, PRADERA]);

		expect(biomas).toEqual([BOSQUE, PRADERA]);
	});

	test.each([
		['un campo desconocido', { color: '#00ff00' }, /forest: /],
		['un campo de clima desconocido', { clima: { presion: { min: 0.5 } } }, /clima/],
		['un rango con min mayor que max', { clima: { humedad: { min: 0.6, max: 0.4 } } }, /clima\.humedad/],
		['un rango con min igual a max', { clima: { humedad: { min: 0.5, max: 0.5 } } }, /clima\.humedad/],
		['un rango fuera de 0 a 1', { clima: { humedad: { max: 1.5 } } }, /clima\.humedad\.max/],
		['una escala de 0', { terreno: { escala: 0, capas: [{ id: 'grass_floor' }] } }, /terreno\.escala/],
		['capas que no crecen', { terreno: { capas: [{ hasta: 0.5, id: 'dirt_floor' }, { hasta: 0.3, id: 'sand' }, { id: 'grass_floor' }] } }, /terreno\.capas\.1\.hasta/],
		['una última capa con hasta', { terreno: { capas: [{ hasta: 0.5, id: 'dirt_floor' }, { hasta: 0.8, id: 'grass_floor' }] } }, /terreno\.capas\.1\.hasta/],
		['una capa anterior sin hasta', { terreno: { capas: [{ id: 'dirt_floor' }, { id: 'grass_floor' }] } }, /terreno\.capas\.0\.hasta/],
		['sin capas', { terreno: { capas: [] } }, /terreno\.capas/],
		['un terreno de las capas que no existe', { terreno: { capas: [{ id: 'piso_lava' }] } }, /terreno\.capas\.0\.id: .*piso_lava/],
		['una feature en las capas', { terreno: { capas: [{ id: 'berry_bush' }] } }, /terreno\.capas\.0\.id: .*berry_bush/],
		['un recurso con terreno y feature', { recursos: { grass_floor: [{ chance: 0.1, terreno: 'tree', feature: 'berry_bush' }] } }, /recursos\.grass_floor\.0/],
		['un recurso sin terreno ni feature', { recursos: { grass_floor: [{ chance: 0.1 }] } }, /recursos\.grass_floor\.0/],
		['un recurso con una feature que es un terreno', { recursos: { grass_floor: [{ chance: 0.1, feature: 'tree' }] } }, /recursos\.grass_floor\.0\.feature: .*tree/],
		['un recurso con feature e item', { recursos: { grass_floor: [{ chance: 0.1, feature: 'berry_bush', item: { id: 'branch' } }] } }, /recursos\.grass_floor\.0/],
		['un recurso con un item que es una feature', { recursos: { grass_floor: [{ chance: 0.1, item: { id: 'berry_bush' } }] } }, /recursos\.grass_floor\.0\.item\.id: .*berry_bush/],
		['un recurso con varios de un item no apilable', { recursos: { grass_floor: [{ chance: 0.1, item: { id: 'axe', cantidad: 2 } }] } }, /recursos\.grass_floor\.0\.item\.cantidad: .*axe/],
		['un recurso con un item perecedero', { recursos: { grass_floor: [{ chance: 0.1, item: { id: 'bread' } }] } }, /recursos\.grass_floor\.0\.item\.id: .*perecedero/],
		['un recurso con un terreno que no existe', { recursos: { grass_floor: [{ chance: 0.1, terreno: 'roble' }] } }, /recursos\.grass_floor\.0\.terreno: .*roble/],
		['un recurso de un terreno que no está en las capas', { recursos: { snow: [{ chance: 0.1, terreno: 'pine_tree' }] } }, /recursos\.snow: /],
		['chances que suman más de 1', { recursos: { grass_floor: [{ chance: 0.7, terreno: 'tree' }, { chance: 0.4, feature: 'berry_bush' }] } }, /recursos\.grass_floor/],
		['una chance de 0', { recursos: { grass_floor: [{ chance: 0, terreno: 'tree' }] } }, /recursos\.grass_floor\.0\.chance/],
		['una especie que no es un actor', { fauna: { chance: 0.4, especies: [{ id: 'bread', peso: 1, cantidad: 1 }] } }, /fauna\.especies\.0\.id: .*bread/],
		['una especie que no existe', { fauna: { chance: 0.4, especies: [{ id: 'dragon', peso: 1, cantidad: 1 }] } }, /fauna\.especies\.0\.id: .*dragon/],
		['un peso de 0', { fauna: { chance: 0.4, especies: [{ id: 'deer', peso: 0, cantidad: 1 }] } }, /fauna\.especies\.0\.peso/],
		['una cantidad con min mayor que max', { fauna: { chance: 0.4, especies: [{ id: 'deer', peso: 1, cantidad: { min: 3, max: 2 } }] } }, /fauna\.especies\.0\.cantidad/],
		['una chance de fauna mayor que 1', { fauna: { chance: 1.5, especies: [{ id: 'deer', peso: 1, cantidad: 1 }] } }, /fauna\.chance/],
		['una descripción vacía', { descripcion: ' ' }, /descripcion/],
		// CLID-1 de `specs/archivo/31-clima-y-temperatura.md`.
		['sin tiempo', { tiempo: undefined }, /tiempo/],
		['sin la temperatura de una estación', { tiempo: { ...TIEMPO, temperatura: { primavera: 1, verano: 2, otono: 3 } } }, /tiempo\.temperatura\.invierno/],
		['una estación desconocida', { tiempo: { ...TIEMPO, temperatura: { ...TIEMPO.temperatura, monzon: 30 } } }, /tiempo\.temperatura/],
	])('%s | error de carga con el archivo, el id y el campo', (_caso, cambio, campo) => {
		const raro = { ...BOSQUE, ...cambio };

		expect(() => cargar([raro, PRADERA])).toThrow(/biomas\.json: forest: /);
		expect(() => cargar([raro, PRADERA])).toThrow(campo);
	});

	test('un id repetido | error que lo nombra', () => {
		expect(() => cargar([BOSQUE, BOSQUE, PRADERA])).toThrow(/forest: id repetido/);
	});

	test('sin biomas | error', () => {
		expect(() => cargar([])).toThrow(/biomas\.json: .*al menos un bioma/);
	});

	test('el último con clima | error: algún lugar no tendría bioma', () => {
		expect(() => cargar([PRADERA, BOSQUE])).toThrow(/biomas\.json: forest: clima: /);
	});

	test('uno sin clima que no es el último | error: los de después no se elegirían nunca', () => {
		expect(() => cargar([PRADERA, { ...PRADERA, id: 'pradera_2' }])).toThrow(/biomas\.json: meadow: clima: /);
	});

});

describe('cerca de otro bioma (la costa, junto a un lago)', () => {

	const LAGO = { ...BOSQUE, id: 'lake', clima: { altitud: { max: 0.04 } } };
	const COSTA = { ...BOSQUE, id: 'shore', clima: { altitud: { max: 0.12 } }, cercaDe: { bioma: 'lake', distancia: 12 } };

	test('un bioma cerca de uno anterior | se carga', () => {
		const { biomas } = cargar([LAGO, COSTA, PRADERA]);

		expect(biomas[1].cercaDe).toEqual({ bioma: 'lake', distancia: 12 });
	});

	test.each([
		['un bioma que no existe', [LAGO, { ...COSTA, cercaDe: { bioma: 'oceano', distancia: 12 } }, PRADERA], /shore: cercaDe\.bioma: .*oceano/],
		['un bioma que está después', [COSTA, LAGO, PRADERA], /shore: cercaDe\.bioma: .*antes/],
		['el mismo bioma', [LAGO, { ...COSTA, cercaDe: { bioma: 'shore', distancia: 12 } }, PRADERA], /shore: cercaDe\.bioma: .*antes/],
		['un bioma que también tiene cercaDe', [LAGO, COSTA, { ...COSTA, id: 'playa', cercaDe: { bioma: 'shore', distancia: 5 } }, PRADERA], /playa: cercaDe\.bioma: /],
		['una distancia de 0', [LAGO, { ...COSTA, cercaDe: { bioma: 'lake', distancia: 0 } }, PRADERA], /shore: cercaDe\.distancia/],
		['una distancia demasiado grande', [LAGO, { ...COSTA, cercaDe: { bioma: 'lake', distancia: 500 } }, PRADERA], /shore: cercaDe\.distancia/],
		['el último', [LAGO, { ...PRADERA, cercaDe: { bioma: 'lake', distancia: 12 } }], /meadow: cercaDe: /],
	])('%s | error de carga con el archivo, el id y el campo', (_caso, biomas, error) => {
		expect(() => cargar(biomas)).toThrow(error);
	});

});

describe('el registro (BIOD-3)', () => {

	beforeAll(() => Definiciones.recargar());

	test('los biomas del juego | están cargados, en el orden de prioridad, y el último acepta todo', () => {
		expect(RegistroDeBiomas.todos().map(({ id }) => id)).toEqual([
			'mountains', 'hills', 'lake', 'shore', 'tundra', 'swamp', 'deep_forest', 'forest', 'meadow',
		]);
		expect(RegistroDeBiomas.todos()[RegistroDeBiomas.todos().length - 1].clima).toBeUndefined();
		expect(RegistroDeBiomas.obtener('forest').nombre).toBe('forest');
		expect(RegistroDeBiomas.existe('meadow')).toBe(true);
	});

	test('un bioma que no existe | error que lo nombra', () => {
		expect(() => RegistroDeBiomas.obtener('desierto')).toThrow('Bioma desconocido: desierto');
	});

	test('los datos del registro | no se pueden modificar', () => {
		expect(() => {
			(RegistroDeBiomas.obtener('forest') as { nombre: string }).nombre = 'jungle';
		}).toThrow(TypeError);
	});

});
