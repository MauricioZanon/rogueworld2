import { cargarDefiniciones } from '../../src/datos/cargarDefiniciones';
import { ARCHIVOS_DE_DATOS } from '../../src/datos/index';
import '../../src/entidades/Definiciones';
import { RegistroDeBiomas } from '../../src/mapa/biomas/RegistroDeBiomas';
import { RegistroDeLocaciones } from '../../src/mapa/locaciones/RegistroDeLocaciones';

/** Cómo se ve cada bioma y cada locación en el mapa del mundo (spec `specs/archivo/33-mapa-del-mundo.md`, punto 1). */

/** Los datos del juego con un cambio en un archivo: `cambiar` recibe una copia de sus datos. */
function cargarCambiando(ruta: string, cambiar: (datos: Record<string, unknown>[]) => void): void {
	cargarDefiniciones(ARCHIVOS_DE_DATOS.map((archivo) => {
		if (archivo.ruta !== ruta) return archivo;
		const datos = JSON.parse(JSON.stringify(archivo.datos)) as Record<string, unknown>[];
		cambiar(datos);
		return { ruta, datos };
	}));
}

describe('el mapa de los biomas (MAPD-1, MAPD-3)', () => {

	test('cada bioma tiene un símbolo de un carácter y un color', () => {
		RegistroDeBiomas.todos().forEach((bioma) => {
			expect([...bioma.mapa.simbolo]).toHaveLength(1);
			expect(bioma.mapa.color).toMatch(/^#[0-9a-fA-F]{6}$/);
		});
	});

	test('los símbolos del contenido', () => {
		const simbolos = Object.fromEntries(RegistroDeBiomas.todos().map(({ id, mapa }) => [id, mapa.simbolo]));
		expect(simbolos).toEqual({
			mountains: '^', hills: 'n', lake: '~', shore: ',', tundra: '*', swamp: '%', deep_forest: '♣', forest: '♠', meadow: '"',
		});
	});

	test.each([
		['sin mapa', (bioma: Record<string, unknown>) => delete bioma.mapa, /biomas\.json: mountains: mapa/],
		['un símbolo de dos caracteres', (bioma: Record<string, unknown>) => bioma.mapa = { simbolo: '^^', color: '#ffffff' }, /mountains: mapa\.simbolo/],
		['un color que no es hexadecimal', (bioma: Record<string, unknown>) => bioma.mapa = { simbolo: '^', color: 'gray' }, /mountains: mapa\.color/],
	])('%s | error de carga con el archivo, el id y el campo', (_caso, cambio, error) => {
		expect(() => cargarCambiando('biomas.json', (biomas) => cambio(biomas[0]))).toThrow(error);
	});

});

describe('el mapa de las locaciones (MAPD-2, MAPD-3)', () => {

	test('cada locación tiene una letra y un color', () => {
		RegistroDeLocaciones.todos().forEach((tipo) => {
			expect(tipo.mapa.simbolo).toMatch(/^[A-Za-z]$/);
			expect(tipo.mapa.color).toMatch(/^#[0-9a-fA-F]{6}$/);
		});
	});

	test('las letras del contenido, sin repetir', () => {
		const simbolos = Object.fromEntries(RegistroDeLocaciones.todos().map(({ id, mapa }) => [id, mapa.simbolo]));
		expect(simbolos).toEqual({
			abandoned_farm: 'F', hermitage: 'H', cave: 'C', old_dungeon: 'D', graveyard: 'G', abandoned_mine: 'M', bandit_camp: 'B',
			ruined_tower: 'T', ancient_ruins: 'R', village: 'V', stone_circle: 'O',
			// Las de las barreras mágicas (BML-3 y BML-4 de `specs/archivo/37-barreras-magicas.md`).
			sunken_ruins: 'S', cursed_mire: 'X',
			// MAGL-1 de `specs/archivo/38-contenido-magico.md`.
			arcane_vault: 'A',
			// Las que llenan los niveles (spec `specs/archivo/62-locaciones-por-nivel.md`).
			hunters_cabin: 'L', fishing_shack: 'f', abandoned_mill: 'W', waystation: 'P', deserter_fort: 'K', ravaged_village: 'r', troll_den: 't', town: 'U',
			goblin_stronghold: 'g', royal_barrow: 'b', sorcerer_tower: 'Z', dwarven_hall: 'd', wyvern_roost: 'Y', ruined_citadel: 'q',
			// Las del subsuelo (SUH-3 de `specs/archivo/63-subsuelo-profundo.md`).
			dwarven_ruins: 'N', spider_queen_lair: 'Q',
		});
	});

	test.each([
		['sin mapa', (tipo: Record<string, unknown>) => delete tipo.mapa, /locaciones\.json: abandoned_farm: mapa/],
		['un símbolo que no es una letra', (tipo: Record<string, unknown>) => tipo.mapa = { simbolo: '#', color: '#ffffff' }, /abandoned_farm: mapa\.simbolo/],
		['un color que no es hexadecimal', (tipo: Record<string, unknown>) => tipo.mapa = { simbolo: 'F', color: 'brown' }, /abandoned_farm: mapa\.color/],
	])('%s | error de carga con el archivo, el id y el campo', (_caso, cambio, error) => {
		expect(() => cargarCambiando('locaciones.json', (tipos) => cambio(tipos[0]))).toThrow(error);
	});

});
