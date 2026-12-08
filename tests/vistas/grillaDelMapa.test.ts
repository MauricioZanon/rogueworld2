import { CELDAS_DEL_MAPA, ajustarGrilla, celdaEnLaGrilla } from '../../src/vistas/gamescreen/utils/celdas';

describe('la grilla del mapa: siempre las mismas celdas (TAM-2)', () => {

	test('son 51×35, impares: el jugador queda en la celda del centro', () => {
		expect(CELDAS_DEL_MAPA).toEqual({ x: 51, y: 35 });
	});

	test.each([
		// 17 entra, pero no es par.
		[960, 600, 16, 72, 20],
		[1530, 1050, 30, 0, 0],
		// El píxel que sobra queda a la derecha y abajo.
		[1531, 1051, 30, 0, 0],
		// Más chico que la grilla: el mínimo.
		[50, 30, 2, -26, -20],
		[0, 0, 2, -51, -35],
	])('ajustarGrilla(%d, %d) | celdas de %d px, margen %d × %d', (ancho, alto, tamaño, margenX, margenY) => {
		expect(ajustarGrilla(ancho, alto)).toEqual({ tamaño, margenX, margenY });
	});

	test('la cantidad de celdas no depende del espacio: en cualquier tamaño, la grilla entra', () => {
		for (const [ancho, alto] of [[800, 600], [1440, 1000], [2560, 1300], [600, 900]]) {
			const { tamaño, margenX, margenY } = ajustarGrilla(ancho, alto);
			expect(tamaño % 2).toBe(0);
			expect(margenX).toBeGreaterThanOrEqual(0);
			expect(margenY).toBeGreaterThanOrEqual(0);
			expect(tamaño * CELDAS_DEL_MAPA.x + (2 * margenX)).toBeLessThanOrEqual(ancho);
			expect(tamaño * CELDAS_DEL_MAPA.y + (2 * margenY)).toBeLessThanOrEqual(alto);
		}
	});

	test.each([
		[72, 20, { i: 0, j: 0 }],
		[71, 20, null],
		[72, 19, null],
		[72 + 16, 20 + 15, { i: 1, j: 0 }],
		[72 + (51 * 16) - 1, 20 + (35 * 16) - 1, { i: 50, j: 34 }],
		[72 + (51 * 16), 20, null],
		[72, 20 + (35 * 16), null],
	])('en el espacio de 960×600, el punto (%d, %d) | celda %p', (x, y, celda) => {
		expect(celdaEnLaGrilla(x, y, ajustarGrilla(960, 600))).toEqual(celda);
	});

});
