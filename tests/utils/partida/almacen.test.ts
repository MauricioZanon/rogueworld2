import {
	AlmacenDePartida, CLAVE_PARTIDA, almacenEnLocalStorage, almacenEnMemoria, obtenerAlmacen, usarAlmacen
} from '../../../src/utils/partida/almacen';

describe.each([
	['localStorage', almacenEnLocalStorage],
	['memoria', almacenEnMemoria],
])('el almacén en %s (ALM-3)', (_nombre, crear: () => AlmacenDePartida) => {

	beforeEach(() => {
		localStorage.clear();
	});

	test('sin partida | leer devuelve null', async () => {
		expect(await crear().leer()).toBeNull();
	});

	test('escribir, leer, reemplazar y borrar', async () => {
		const almacen = crear();

		await almacen.escribir('primera');
		expect(await almacen.leer()).toBe('primera');
		await almacen.escribir('segunda');
		expect(await almacen.leer()).toBe('segunda');
		await almacen.borrar();
		expect(await almacen.leer()).toBeNull();
		await almacen.borrar();
	});

	test('escribir al cerrar | sincrónico: se lee lo escrito', async () => {
		const almacen = crear();

		almacen.escribirAlCerrar('al cerrar');

		expect(await almacen.leer()).toBe('al cerrar');
	});

});

describe('qué almacén se usa (ALM-3)', () => {

	afterEach(() => {
		usarAlmacen(null);
		delete window.rogueworld;
		localStorage.clear();
	});

	test('sin Electron | el de localStorage', async () => {
		await obtenerAlmacen().escribir('texto');

		expect(localStorage.getItem(CLAVE_PARTIDA)).toBe('texto');
	});

	test('con la API del preload | la de Electron', () => {
		const electron = almacenEnMemoria();
		window.rogueworld = { partida: electron, salir: () => undefined };

		expect(obtenerAlmacen()).toBe(electron);
	});

	test('usarAlmacen | ese, hasta usarAlmacen(null)', () => {
		const propio = almacenEnMemoria();
		usarAlmacen(propio);
		expect(obtenerAlmacen()).toBe(propio);

		usarAlmacen(null);
		expect(obtenerAlmacen()).not.toBe(propio);
	});

});
