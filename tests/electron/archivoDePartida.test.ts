/** @jest-environment node */
import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import * as zlib from 'zlib';
import { NOMBRE_DEL_ARCHIVO, NOMBRE_DEL_ARCHIVO_VIEJO, borrarPartida, escribirPartida, leerPartida } from '../../electron/archivoDePartida';

describe('el archivo de la partida en el proceso principal (ALM-1)', () => {

	let carpeta: string;

	beforeEach(() => {
		carpeta = fs.mkdtempSync(path.join(os.tmpdir(), 'rogueworld2-'));
	});

	afterEach(() => {
		fs.rmSync(carpeta, { recursive: true, force: true });
	});

	test('sin partida | leer devuelve null', () => {
		expect(leerPartida(carpeta)).toBeNull();
	});

	test('escribir y leer | devuelve lo escrito, sin dejar el archivo temporal', () => {
		escribirPartida(carpeta, '{"a":1}');

		expect(leerPartida(carpeta)).toBe('{"a":1}');
		expect(fs.readdirSync(carpeta)).toEqual([NOMBRE_DEL_ARCHIVO]);
	});

	test('escribir otra vez | reemplaza', () => {
		escribirPartida(carpeta, 'primera');
		escribirPartida(carpeta, 'segunda');

		expect(leerPartida(carpeta)).toBe('segunda');
	});

	test('una carpeta que todavía no existe | se crea', () => {
		const adentro = path.join(carpeta, 'datos');

		escribirPartida(adentro, 'texto');

		expect(leerPartida(adentro)).toBe('texto');
	});

	test('borrar | leer devuelve null; borrar sin partida no falla', () => {
		escribirPartida(carpeta, 'texto');

		borrarPartida(carpeta);
		borrarPartida(carpeta);

		expect(leerPartida(carpeta)).toBeNull();
	});

	test('escribir algo que no es texto | error, y el guardado anterior queda', () => {
		escribirPartida(carpeta, 'anterior');

		expect(() => escribirPartida(carpeta, 42 as unknown as string)).toThrow(/texto/);
		expect(leerPartida(carpeta)).toBe('anterior');
	});

	describe('comprimido (PLC-1, PLC-2 de `specs/archivo/52-partidas-largas.md`)', () => {

		test('escribir | el archivo en disco es gzip, y leerlo da el mismo texto', () => {
			const texto = JSON.stringify({ chunks: Array.from({ length: 200 }, (_, i) => ({ cx: i, tiles: [] })) });

			escribirPartida(carpeta, texto);

			expect(NOMBRE_DEL_ARCHIVO).toBe('partida.json.gz');
			const enDisco = fs.readFileSync(path.join(carpeta, NOMBRE_DEL_ARCHIVO));
			// Los dos bytes mágicos de gzip.
			expect([enDisco[0], enDisco[1]]).toEqual([0x1f, 0x8b]);
			expect(zlib.gunzipSync(enDisco).toString('utf8')).toBe(texto);
			expect(enDisco.length).toBeLessThan(Buffer.byteLength(texto));
			expect(leerPartida(carpeta)).toBe(texto);
		});

		test('solo el partida.json viejo | leer lo devuelve; el siguiente guardado deja solo el .gz', () => {
			fs.writeFileSync(path.join(carpeta, NOMBRE_DEL_ARCHIVO_VIEJO), 'vieja', 'utf8');

			expect(leerPartida(carpeta)).toBe('vieja');

			escribirPartida(carpeta, 'nueva');

			expect(fs.readdirSync(carpeta)).toEqual([NOMBRE_DEL_ARCHIVO]);
			expect(leerPartida(carpeta)).toBe('nueva');
		});

		test('con los dos | se lee el comprimido', () => {
			escribirPartida(carpeta, 'comprimida');
			fs.writeFileSync(path.join(carpeta, NOMBRE_DEL_ARCHIVO_VIEJO), 'vieja', 'utf8');

			expect(leerPartida(carpeta)).toBe('comprimida');
		});

		test('borrar | borra los dos', () => {
			escribirPartida(carpeta, 'comprimida');
			fs.writeFileSync(path.join(carpeta, NOMBRE_DEL_ARCHIVO_VIEJO), 'vieja', 'utf8');

			borrarPartida(carpeta);

			expect(fs.readdirSync(carpeta)).toEqual([]);
			expect(leerPartida(carpeta)).toBeNull();
		});

	});

});
