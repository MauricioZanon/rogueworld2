import { TAMAÑO_CHUNK } from '../../src/mapa/Chunk';
import { PosicionGlobal, PosicionLocal, modificarTx, modificarTy, obtenerGlobal, obtenerLocal } from '../../src/mapa/Posicion';

describe("obtenerGlobal", () => {
	
	test("Con posicion local válida - Devuelve posición global con valores esperados", () => {
		const pos: PosicionLocal = {
			cx: 1,
			cy: 2,
			cz: 0,
			tx: 10,
			ty: 4,
		};
		const posGlobalEsperada: PosicionGlobal = {
			x: 35,
			y: 54,
			z: 0,
		};

		const resultado = obtenerGlobal(pos);

		expect(resultado).toStrictEqual(posGlobalEsperada);
	});

	test("Con posicion local válida con valores negativos - Devuelve posición global con valores esperados", () => {
		const pos: PosicionLocal = {
			cx: -2,
			cy: -1,
			cz: 0,
			tx: 10,
			ty: 15,
		};
		const posGlobalEsperada: PosicionGlobal = {
			x: -40,
			y: -10,
			z: 0,
		};

		const resultado = obtenerGlobal(pos);

		expect(resultado).toStrictEqual(posGlobalEsperada);
	});

});

describe("obtenerLocal", () => {
	test("Con posicion global válida - Devuelve posición local con valores esperados", () => {
		const pos: PosicionGlobal = {
			x: 26,
			y: 15,
			z: 0,
		};

		const posLocalEsperada: PosicionLocal = {
			cx: 1,
			cy: 0,
			cz: 0,
			tx: 1,
			ty: 15,
		};

		const resultado = obtenerLocal(pos);

		expect(resultado).toStrictEqual(posLocalEsperada);

	});

	test("Con posicion global válida con valores negativos - Devuelve posición local con valores esperados", () => {
		const pos: PosicionGlobal = {
			x: -26,
			y: -15,
			z: 0,
		};

		const posLocalEsperada: PosicionLocal = {
			cx: -2,
			cy: -1,
			cz: 0,
			tx: 24,
			ty: 10,
		};

		const resultado = obtenerLocal(pos);

		expect(resultado).toStrictEqual(posLocalEsperada);

	});
});
describe('modificarTx / modificarTy (B6)', () => {

	const ORIGEN: PosicionLocal = { cx: 0, cy: 0, cz: 0, tx: 0, ty: 0 };

	// Cada caso: tx inicial, delta → cx y tx esperados. Se compara contra la conversión global, que es la referencia.
	test.each([
		[0, -1, -1, 24],
		[0, -25, -1, 0],
		[0, -26, -2, 24],
		[0, -60, -3, 15],
		[10, -60, -2, 0],
		[24, 1, 1, 0],
		[0, 60, 2, 10],
		[5, 0, 0, 5],
	])('tx %i con delta %i | cx %i, tx %i', (txInicial, delta, cxEsperado, txEsperado) => {
		const posicion = { ...ORIGEN, tx: txInicial };
		const esperada = obtenerLocal({ x: txInicial + delta, y: 0, z: 0 });

		modificarTx(posicion, delta);

		expect(posicion).toEqual({ ...ORIGEN, cx: cxEsperado, tx: txEsperado });
		expect(posicion).toEqual(esperada);
	});

	test.each([
		[0, -26, -2, 24],
		[0, -60, -3, 15],
		[3, 50, 2, 3],
	])('ty %i con delta %i | cy %i, ty %i', (tyInicial, delta, cyEsperado, tyEsperado) => {
		const posicion = { ...ORIGEN, ty: tyInicial };

		modificarTy(posicion, delta);

		expect(posicion).toEqual({ ...ORIGEN, cy: cyEsperado, ty: tyEsperado });
	});

	test('desde un chunk negativo | el resultado coincide con la conversión a global', () => {
		const posicion: PosicionLocal = { cx: -3, cy: 2, cz: 1, tx: 7, ty: 19 };
		const global = obtenerGlobal(posicion);

		modificarTx(posicion, -83);
		modificarTy(posicion, -71);

		expect(posicion).toEqual(obtenerLocal({ x: global.x - 83, y: global.y - 71, z: 1 }));
	});

});
