import {
	Direccion, Direcciones, NOROESTE, NORTE, NORESTE, ESTE, SUDESTE, SUR, SUDOESTE, OESTE,
} from '../../src/mapa/Direcciones';
import { PosicionLocal } from '../../src/mapa/Posicion';

const SENTIDO_HORARIO: Direccion[] = [NORTE, NORESTE, ESTE, SUDESTE, SUR, SUDOESTE, OESTE, NOROESTE];

describe('rotarEnSentidoHorario', () => {

	test('con un objeto {x, y} que no es una constante | devuelve la constante siguiente', () => {
		expect(Direcciones.rotarEnSentidoHorario({ x: 0, y: -1 })).toBe(NORESTE);
	});

	test('con cada constante | devuelve la siguiente en sentido horario', () => {
		SENTIDO_HORARIO.forEach((direccion, i) => {
			expect(Direcciones.rotarEnSentidoHorario(direccion)).toBe(SENTIDO_HORARIO[(i + 1) % 8]);
		});
	});

	test('con repeticiones | rota esa cantidad de octavos', () => {
		expect(Direcciones.rotarEnSentidoHorario(NORTE, 2)).toBe(ESTE);
		expect(Direcciones.rotarEnSentidoHorario({ x: -1, y: 0 }, 3)).toBe(NORESTE);
		expect(Direcciones.rotarEnSentidoHorario(SUR, 8)).toBe(SUR);
	});

	test('con una dirección calculada | rota igual que con la constante', () => {
		const calculada = Direcciones.obtenerDireccionDesde(
			{ cx: 0, cy: 0, cz: 0, tx: 5, ty: 5 },
			{ cx: 0, cy: 0, cz: 0, tx: 5, ty: 4 },
		);

		expect(Direcciones.rotarEnSentidoHorario(calculada, 2)).toBe(ESTE);
	});

});

describe('rotarEnSentidoAntihorario', () => {

	test('con un objeto {x, y} que no es una constante | devuelve la constante anterior', () => {
		expect(Direcciones.rotarEnSentidoAntihorario({ x: 0, y: -1 })).toBe(NOROESTE);
	});

	test('con cada constante | devuelve la anterior en sentido horario', () => {
		SENTIDO_HORARIO.forEach((direccion, i) => {
			expect(Direcciones.rotarEnSentidoAntihorario(direccion)).toBe(SENTIDO_HORARIO[(i + 7) % 8]);
		});
	});

	test('con repeticiones | rota esa cantidad de octavos', () => {
		expect(Direcciones.rotarEnSentidoAntihorario(NORTE, 2)).toBe(OESTE);
		expect(Direcciones.rotarEnSentidoAntihorario({ x: 1, y: 1 }, 3)).toBe(NORTE);
	});

});

describe('obtenerDireccionDesde', () => {
	const centro: PosicionLocal = { cx: 0, cy: 0, cz: 0, tx: 10, ty: 10 };

	test('con la misma posición | devuelve null', () => {
		expect(Direcciones.obtenerDireccionDesde(centro, centro)).toBeNull();
		expect(Direcciones.obtenerDireccionDesde(centro, { ...centro })).toBeNull();
	});

	test('con posiciones vecinas | devuelve la constante exportada', () => {
		SENTIDO_HORARIO.forEach((direccion) => {
			const destino = { ...centro, tx: centro.tx + direccion.x, ty: centro.ty + direccion.y };

			expect(Direcciones.obtenerDireccionDesde(centro, destino)).toBe(direccion);
		});
	});

	test('con posiciones lejanas | devuelve la constante de la dirección general', () => {
		const destino = { ...centro, tx: 20, ty: 2 };

		expect(Direcciones.obtenerDireccionDesde(centro, destino)).toBe(NORESTE);
	});

	test('entre chunks distintos | de tx 24 en cx 0 a tx 0 en cx 1 devuelve ESTE', () => {
		const origen: PosicionLocal = { cx: 0, cy: 0, cz: 0, tx: 24, ty: 3 };
		const destino: PosicionLocal = { cx: 1, cy: 0, cz: 0, tx: 0, ty: 3 };

		expect(Direcciones.obtenerDireccionDesde(origen, destino)).toBe(ESTE);
	});

	test('entre chunks distintos en diagonal | de cx -1 cy -1 a cx 0 cy 0 devuelve SUDESTE', () => {
		const origen: PosicionLocal = { cx: -1, cy: -1, cz: 0, tx: 24, ty: 24 };
		const destino: PosicionLocal = { cx: 0, cy: 0, cz: 0, tx: 0, ty: 0 };

		expect(Direcciones.obtenerDireccionDesde(origen, destino)).toBe(SUDESTE);
	});

});
