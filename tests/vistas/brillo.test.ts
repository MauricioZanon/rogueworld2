import Tile from '../../src/mapa/Tile';
import { ALFA_RECORDADO, alfaHexa, brilloDe } from '../../src/vistas/gamescreen/utils/brillo';

/** Cómo se dibuja la luz de cada tile (LUZI-1 de `specs/archivo/16-luz-y-fuego.md`). */

describe('brillo', () => {

	test('alfaHexa | dos dígitos, entre 00 y ff', () => {
		expect(alfaHexa(1)).toBe('ff');
		expect(alfaHexa(0)).toBe('00');
		expect(alfaHexa(0.02)).toBe('05');
		expect(alfaHexa(0.4)).toBe('66');
		expect(alfaHexa(2)).toBe('ff');
	});

	test('brilloDe | el que calculó el FOV o, sin él, 1', () => {
		const lejos = {} as Tile;
		const cerca = {} as Tile;
		const vision = { brillo: new Map([[cerca, 0.3]]) };
		expect(brilloDe(cerca, vision as never)).toBe(0.3);
		expect(brilloDe(lejos, vision as never)).toBe(1);
		expect(brilloDe(cerca, {} as never)).toBe(1);
	});

	test('lo recordado | se ve menos que lo iluminado y más que lo que se ve a oscuras', () => {
		expect(ALFA_RECORDADO).toBeLessThan(1);
		expect(ALFA_RECORDADO).toBeGreaterThan(0.3);
	});

});
