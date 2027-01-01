import { cargarDefiniciones } from '../../src/datos/cargarDefiniciones';
import { ARCHIVOS_DE_DATOS } from '../../src/datos/index';
import Definiciones from '../../src/entidades/Definiciones';
import { FABRICAS } from '../../src/mapa/locaciones/fabricas';
import { FABRICAS_DE_LOCACIONES } from '../../src/mapa/locaciones/nombresDeFabricas';
import { RegistroDeLocaciones } from '../../src/mapa/locaciones/RegistroDeLocaciones';

/** Los datos de las locaciones (spec `specs/archivo/30-locaciones-procedurales.md`, punto 1). */

const GRANJA = {
	id: 'abandoned_farm',
	nombre: 'abandoned farm',
	descripcion: 'A farm.',
	fabrica: 'granja',
	peso: 3,
	radio: 15,
	biomas: ['meadow', 'forest'],
	distancia: { min: 2, max: 24 },
	mapa: { simbolo: 'F', color: '#c8a060' },
};

const ERMITA = {
	id: 'hermitage', nombre: 'hermitage', descripcion: 'A hut.', fabrica: 'ermita', peso: 1, radio: 10, mapa: { simbolo: 'H', color: '#a0c0a0' },
};

/** Todos los datos del juego, con estas locaciones en lugar de las de `locaciones.json`. */
function cargar(locaciones: unknown[]): ReturnType<typeof cargarDefiniciones> {
	return cargarDefiniciones([
		...ARCHIVOS_DE_DATOS.filter(({ ruta }) => ruta !== 'locaciones.json'),
		{ ruta: 'locaciones.json', datos: locaciones },
	]);
}

describe('locaciones.json (LOCD-1, LOCD-2)', () => {

	test('locaciones válidas | las devuelve en orden', () => {
		const { locaciones } = cargar([GRANJA, ERMITA]);

		expect(locaciones).toEqual([GRANJA, ERMITA]);
	});

	test.each([
		['un campo desconocido', { color: '#00ff00' }, /abandoned_farm: /],
		['una fábrica que no existe', { fabrica: 'castillo' }, /fabrica/],
		['un bioma que no existe', { biomas: ['meadow', 'volcan'] }, /biomas\.1: .*volcan/],
		['una lista de biomas vacía', { biomas: [] }, /biomas/],
		['una distancia con min mayor que max', { distancia: { min: 5, max: 3 } }, /distancia/],
		['una distancia negativa', { distancia: { min: -1 } }, /distancia\.min/],
		['una distancia con decimales', { distancia: { min: 1.5 } }, /distancia\.min/],
		['un peso de 0', { peso: 0 }, /peso/],
		['un radio de 0', { radio: 0 }, /radio/],
		['un nombre vacío', { nombre: ' ' }, /nombre/],
	])('%s | error de carga con el archivo, el id y el campo', (_caso, cambio, campo) => {
		const rara = { ...GRANJA, ...cambio };

		expect(() => cargar([rara, ERMITA])).toThrow(/locaciones\.json: abandoned_farm: /);
		expect(() => cargar([rara, ERMITA])).toThrow(campo);
	});

	test('un id repetido | error que lo nombra', () => {
		expect(() => cargar([GRANJA, GRANJA])).toThrow(/abandoned_farm: id repetido/);
	});

	test('los datos del juego | cargan', () => {
		expect(() => cargar(ARCHIVOS_DE_DATOS.find(({ ruta }) => ruta === 'locaciones.json').datos)).not.toThrow();
	});

});

describe('RegistroDeLocaciones (LOCD-3)', () => {

	afterEach(() => Definiciones.recargar());

	test('después de cargar los datos | están todas, en orden', () => {
		const ids = RegistroDeLocaciones.todos().map(({ id }) => id);

		expect(ids).toEqual(['abandoned_farm', 'hermitage', 'cave', 'old_dungeon', 'graveyard', 'abandoned_mine', 'bandit_camp', 'ruined_tower', 'ancient_ruins', 'village', 'stone_circle',
			// Las de las barreras mágicas (BML-3 y BML-4 de `specs/archivo/37-barreras-magicas.md`).
			'sunken_ruins', 'cursed_mire',
			// La bóveda arcana (MAGL-1 de `specs/archivo/38-contenido-magico.md`).
			'arcane_vault',
			// Las que llenan los niveles (spec `specs/archivo/62-locaciones-por-nivel.md`).
			'hunters_cabin', 'abandoned_mill', 'fishing_shack', 'waystation', 'deserter_fort', 'ravaged_village', 'troll_den', 'town', 'goblin_stronghold', 'royal_barrow', 'sorcerer_tower',
			'dwarven_hall', 'wyvern_roost', 'ruined_citadel',
			// Las del subsuelo (SUH-3 de `specs/archivo/63-subsuelo-profundo.md`).
			'dwarven_ruins', 'spider_queen_lair',
		]);
		expect(RegistroDeLocaciones.obtener('abandoned_farm').nombre).toBe('abandoned farm');
		expect(RegistroDeLocaciones.existe('castillo')).toBe(false);
	});

	test('un id que no existe | error que lo nombra', () => {
		expect(() => RegistroDeLocaciones.obtener('castillo')).toThrow('Locación desconocida: castillo');
	});

	test('son de solo lectura', () => {
		expect(() => {
			(RegistroDeLocaciones.obtener('abandoned_farm') as { peso: number }).peso = 10;
		}).toThrow(TypeError);
	});

	test('cargar | cambia la versión', () => {
		const antes = RegistroDeLocaciones.version;
		Definiciones.recargar();

		expect(RegistroDeLocaciones.version).not.toBe(antes);
	});

});

describe('las fábricas', () => {

	test('cada nombre de FABRICAS_DE_LOCACIONES tiene su fábrica, y no hay otras', () => {
		expect(Object.keys(FABRICAS).sort()).toEqual([...FABRICAS_DE_LOCACIONES].sort());
	});

});
