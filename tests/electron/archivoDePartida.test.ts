/** @jest-environment node */
import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import { NOMBRE_DEL_ARCHIVO, borrarPartida, escribirPartida, leerPartida } from '../../electron/archivoDePartida';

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

});
