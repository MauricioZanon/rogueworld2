import { cargarDefiniciones } from '../../src/datos/cargarDefiniciones';
import { ARCHIVOS_DE_DATOS } from '../../src/datos/index';
import Definiciones from '../../src/entidades/Definiciones';
import { RegistroDeBiomas } from '../../src/mapa/biomas/RegistroDeBiomas';

/** Los datos de los biomas (spec `specs/archivo/biomas.md`, punto 1). */

/** El tiempo de un bioma (CLID-1 de `specs/archivo/clima-y-temperatura.md`). */
const TIEMPO = { temperatura: { primavera: 11, verano: 20, otono: 10, invierno: -3 }, precipitacion: 0.25, niebla: 0.1 };

const BOSQUE = {
	id: 'bosque',
	nombre: 'forest',
	descripcion: 'Woods.',
	clima: { humedad: { min: 0.5 }, altitud: { min: 0.1, max: 0.9 } },
	terreno: { escala: 1.5, capas: [{ hasta: 0.2, id: 'piso_tierra' }, { id: 'piso_pasto' }] },
	recursos: { piso_pasto: [{ chance: 0.3, terreno: 'arbol' }, { chance: 0.02, feature: 'arbusto_bayas' }] },
	fauna: { chance: 0.4, especies: [{ id: 'ciervo', peso: 2, cantidad: { min: 2, max: 4 } }, { id: 'conejo', peso: 1, cantidad: 1 }] },
	tiempo: TIEMPO,
	mapa: { simbolo: '♠', color: '#2e7d32' },
};

const PRADERA = {
	id: 'pradera', nombre: 'meadow', descripcion: 'Grass.', terreno: { capas: [{ id: 'piso_pasto' }] }, tiempo: TIEMPO,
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
		['un campo desconocido', { color: '#00ff00' }, /bosque: /],
		['un campo de clima desconocido', { clima: { presion: { min: 0.5 } } }, /clima/],
		['un rango con min mayor que max', { clima: { humedad: { min: 0.6, max: 0.4 } } }, /clima\.humedad/],
		['un rango con min igual a max', { clima: { humedad: { min: 0.5, max: 0.5 } } }, /clima\.humedad/],
		['un rango fuera de 0 a 1', { clima: { humedad: { max: 1.5 } } }, /clima\.humedad\.max/],
		['una escala de 0', { terreno: { escala: 0, capas: [{ id: 'piso_pasto' }] } }, /terreno\.escala/],
		['capas que no crecen', { terreno: { capas: [{ hasta: 0.5, id: 'piso_tierra' }, { hasta: 0.3, id: 'piso_arena' }, { id: 'piso_pasto' }] } }, /terreno\.capas\.1\.hasta/],
		['una última capa con hasta', { terreno: { capas: [{ hasta: 0.5, id: 'piso_tierra' }, { hasta: 0.8, id: 'piso_pasto' }] } }, /terreno\.capas\.1\.hasta/],
		['una capa anterior sin hasta', { terreno: { capas: [{ id: 'piso_tierra' }, { id: 'piso_pasto' }] } }, /terreno\.capas\.0\.hasta/],
		['sin capas', { terreno: { capas: [] } }, /terreno\.capas/],
		['un terreno de las capas que no existe', { terreno: { capas: [{ id: 'piso_lava' }] } }, /terreno\.capas\.0\.id: .*piso_lava/],
		['una feature en las capas', { terreno: { capas: [{ id: 'arbusto_bayas' }] } }, /terreno\.capas\.0\.id: .*arbusto_bayas/],
		['un recurso con terreno y feature', { recursos: { piso_pasto: [{ chance: 0.1, terreno: 'arbol', feature: 'arbusto_bayas' }] } }, /recursos\.piso_pasto\.0/],
		['un recurso sin terreno ni feature', { recursos: { piso_pasto: [{ chance: 0.1 }] } }, /recursos\.piso_pasto\.0/],
		['un recurso con una feature que es un terreno', { recursos: { piso_pasto: [{ chance: 0.1, feature: 'arbol' }] } }, /recursos\.piso_pasto\.0\.feature: .*arbol/],
		['un recurso con un terreno que no existe', { recursos: { piso_pasto: [{ chance: 0.1, terreno: 'roble' }] } }, /recursos\.piso_pasto\.0\.terreno: .*roble/],
		['un recurso de un terreno que no está en las capas', { recursos: { piso_nieve: [{ chance: 0.1, terreno: 'pino' }] } }, /recursos\.piso_nieve: /],
		['chances que suman más de 1', { recursos: { piso_pasto: [{ chance: 0.7, terreno: 'arbol' }, { chance: 0.4, feature: 'arbusto_bayas' }] } }, /recursos\.piso_pasto/],
		['una chance de 0', { recursos: { piso_pasto: [{ chance: 0, terreno: 'arbol' }] } }, /recursos\.piso_pasto\.0\.chance/],
		['una especie que no es un actor', { fauna: { chance: 0.4, especies: [{ id: 'pan', peso: 1, cantidad: 1 }] } }, /fauna\.especies\.0\.id: .*pan/],
		['una especie que no existe', { fauna: { chance: 0.4, especies: [{ id: 'dragon', peso: 1, cantidad: 1 }] } }, /fauna\.especies\.0\.id: .*dragon/],
		['un peso de 0', { fauna: { chance: 0.4, especies: [{ id: 'ciervo', peso: 0, cantidad: 1 }] } }, /fauna\.especies\.0\.peso/],
		['una cantidad con min mayor que max', { fauna: { chance: 0.4, especies: [{ id: 'ciervo', peso: 1, cantidad: { min: 3, max: 2 } }] } }, /fauna\.especies\.0\.cantidad/],
		['una chance de fauna mayor que 1', { fauna: { chance: 1.5, especies: [{ id: 'ciervo', peso: 1, cantidad: 1 }] } }, /fauna\.chance/],
		['una descripción vacía', { descripcion: ' ' }, /descripcion/],
		// CLID-1 de `specs/archivo/clima-y-temperatura.md`.
		['sin tiempo', { tiempo: undefined }, /tiempo/],
		['una precipitación mayor que 1', { tiempo: { ...TIEMPO, precipitacion: 1.2 } }, /tiempo\.precipitacion/],
		['una niebla negativa', { tiempo: { ...TIEMPO, niebla: -0.1 } }, /tiempo\.niebla/],
		['sin la temperatura de una estación', { tiempo: { ...TIEMPO, temperatura: { primavera: 1, verano: 2, otono: 3 } } }, /tiempo\.temperatura\.invierno/],
		['una estación desconocida', { tiempo: { ...TIEMPO, temperatura: { ...TIEMPO.temperatura, monzon: 30 } } }, /tiempo\.temperatura/],
	])('%s | error de carga con el archivo, el id y el campo', (_caso, cambio, campo) => {
		const raro = { ...BOSQUE, ...cambio };

		expect(() => cargar([raro, PRADERA])).toThrow(/biomas\.json: bosque: /);
		expect(() => cargar([raro, PRADERA])).toThrow(campo);
	});

	test('un id repetido | error que lo nombra', () => {
		expect(() => cargar([BOSQUE, BOSQUE, PRADERA])).toThrow(/bosque: id repetido/);
	});

	test('sin biomas | error', () => {
		expect(() => cargar([])).toThrow(/biomas\.json: .*al menos un bioma/);
	});

	test('el último con clima | error: algún lugar no tendría bioma', () => {
		expect(() => cargar([PRADERA, BOSQUE])).toThrow(/biomas\.json: bosque: clima: /);
	});

	test('uno sin clima que no es el último | error: los de después no se elegirían nunca', () => {
		expect(() => cargar([PRADERA, { ...PRADERA, id: 'pradera_2' }])).toThrow(/biomas\.json: pradera: clima: /);
	});

});

describe('cerca de otro bioma (la costa, junto a un lago)', () => {

	const LAGO = { ...BOSQUE, id: 'lago', clima: { altitud: { max: 0.04 } } };
	const COSTA = { ...BOSQUE, id: 'costa', clima: { altitud: { max: 0.12 } }, cercaDe: { bioma: 'lago', distancia: 12 } };

	test('un bioma cerca de uno anterior | se carga', () => {
		const { biomas } = cargar([LAGO, COSTA, PRADERA]);

		expect(biomas[1].cercaDe).toEqual({ bioma: 'lago', distancia: 12 });
	});

	test.each([
		['un bioma que no existe', [LAGO, { ...COSTA, cercaDe: { bioma: 'oceano', distancia: 12 } }, PRADERA], /costa: cercaDe\.bioma: .*oceano/],
		['un bioma que está después', [COSTA, LAGO, PRADERA], /costa: cercaDe\.bioma: .*antes/],
		['el mismo bioma', [LAGO, { ...COSTA, cercaDe: { bioma: 'costa', distancia: 12 } }, PRADERA], /costa: cercaDe\.bioma: .*antes/],
		['un bioma que también tiene cercaDe', [LAGO, COSTA, { ...COSTA, id: 'playa', cercaDe: { bioma: 'costa', distancia: 5 } }, PRADERA], /playa: cercaDe\.bioma: /],
		['una distancia de 0', [LAGO, { ...COSTA, cercaDe: { bioma: 'lago', distancia: 0 } }, PRADERA], /costa: cercaDe\.distancia/],
		['una distancia demasiado grande', [LAGO, { ...COSTA, cercaDe: { bioma: 'lago', distancia: 500 } }, PRADERA], /costa: cercaDe\.distancia/],
		['el último', [LAGO, { ...PRADERA, cercaDe: { bioma: 'lago', distancia: 12 } }], /pradera: cercaDe: /],
	])('%s | error de carga con el archivo, el id y el campo', (_caso, biomas, error) => {
		expect(() => cargar(biomas)).toThrow(error);
	});

});

describe('el registro (BIOD-3)', () => {

	beforeAll(() => Definiciones.recargar());

	test('los biomas del juego | están cargados, en el orden de prioridad, y el último acepta todo', () => {
		expect(RegistroDeBiomas.todos().map(({ id }) => id)).toEqual([
			'montana', 'colinas', 'lago', 'costa', 'tundra', 'pantano', 'bosque_profundo', 'bosque', 'pradera',
		]);
		expect(RegistroDeBiomas.todos()[RegistroDeBiomas.todos().length - 1].clima).toBeUndefined();
		expect(RegistroDeBiomas.obtener('bosque').nombre).toBe('forest');
		expect(RegistroDeBiomas.existe('pradera')).toBe(true);
	});

	test('un bioma que no existe | error que lo nombra', () => {
		expect(() => RegistroDeBiomas.obtener('desierto')).toThrow('Bioma desconocido: desierto');
	});

	test('los datos del registro | no se pueden modificar', () => {
		expect(() => {
			(RegistroDeBiomas.obtener('bosque') as { nombre: string }).nombre = 'jungle';
		}).toThrow(TypeError);
	});

});
