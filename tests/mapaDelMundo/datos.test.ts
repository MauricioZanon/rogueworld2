import { cargarDefiniciones } from '../../src/datos/cargarDefiniciones';
import { ARCHIVOS_DE_DATOS } from '../../src/datos/index';
import '../../src/entidades/Definiciones';
import { RegistroDeBiomas } from '../../src/mapa/biomas/RegistroDeBiomas';
import { RegistroDeLocaciones } from '../../src/mapa/locaciones/RegistroDeLocaciones';

/** Cómo se ve cada bioma y cada locación en el mapa del mundo (spec `specs/archivo/mapa-del-mundo.md`, punto 1). */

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
			montana: '^', colinas: 'n', lago: '~', costa: ',', tundra: '*', pantano: '%', bosque_profundo: '♣', bosque: '♠', pradera: '"',
		});
	});

	test.each([
		['sin mapa', (bioma: Record<string, unknown>) => delete bioma.mapa, /biomas\.json: montana: mapa/],
		['un símbolo de dos caracteres', (bioma: Record<string, unknown>) => bioma.mapa = { simbolo: '^^', color: '#ffffff' }, /montana: mapa\.simbolo/],
		['un color que no es hexadecimal', (bioma: Record<string, unknown>) => bioma.mapa = { simbolo: '^', color: 'gray' }, /montana: mapa\.color/],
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
			granja: 'F', ermita: 'H', cueva_goblin: 'C', dungeon: 'D', cementerio: 'G', mina_abandonada: 'M', campamento_bandidos: 'B',
			torre_en_ruinas: 'T', ruinas_antiguas: 'R', aldea: 'V', circulo_de_piedras: 'O',
			// Las de las barreras mágicas (BML-3 y BML-4 de `specs/archivo/barreras-magicas.md`).
			ruinas_sumergidas: 'S', pantano_maldito: 'X',
			// MAGL-1 de `specs/archivo/contenido-magico.md`.
			boveda_arcana: 'A',
		});
	});

	test.each([
		['sin mapa', (tipo: Record<string, unknown>) => delete tipo.mapa, /locaciones\.json: granja: mapa/],
		['un símbolo que no es una letra', (tipo: Record<string, unknown>) => tipo.mapa = { simbolo: '#', color: '#ffffff' }, /granja: mapa\.simbolo/],
		['un color que no es hexadecimal', (tipo: Record<string, unknown>) => tipo.mapa = { simbolo: 'F', color: 'brown' }, /granja: mapa\.color/],
	])('%s | error de carga con el archivo, el id y el campo', (_caso, cambio, error) => {
		expect(() => cargarCambiando('locaciones.json', (tipos) => cambio(tipos[0]))).toThrow(error);
	});

});
