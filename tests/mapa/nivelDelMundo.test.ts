import { construirRegion, Locacion, locacionDeLaRegion } from '../../src/mapa/locaciones/locaciones';
import Mapa from '../../src/mapa/Mapa';
import { limitar, NIVEL_MAXIMO, nivelDelMundo, nivelPorDistancia, nivelPorProfundidad, nivelPorTiempo, peligroDelNivel } from '../../src/mapa/nivelDelMundo';
import * as Nivel from '../../src/mapa/nivelDelMundo';
import { RegionesConstruidas } from '../../src/mapa/regionesConstruidas';
import { capturarPartida, restaurarPartida } from '../../src/utils/partida/guardado';
import { comenzarNuevaPartida } from '../../src/utils/partida/nuevaPartida';
import RNG from '../../src/utils/RNG/RNG';

/** El nivel del mundo (spec `specs/archivo/57-niveles-del-mundo.md`, punto 1). */

const chunk = (cx: number, cy: number, cz = 0): { cx: number, cy: number, cz: number } => ({ cx, cy, cz });

describe('nivelDelMundo (NVM-1)', () => {

	test.each([
		[0, 0, 0, 1], [5, 5, 0, 1], [6, 0, 0, 2], [0, -6, 0, 2], [13, -2, 0, 3], [50, 0, 0, 8], [1000, 1000, 0, 8],
		// El primer subsuelo no suma; cada uno más abajo, 1.
		[0, 0, 1, 1], [0, 0, 2, 2], [0, 0, 3, 3], [6, 0, 3, 4], [40, 0, 5, 8],
	])('el chunk %i,%i,%i | nivel %i', (cx, cy, cz, nivel) => {
		expect(nivelDelMundo(chunk(cx, cy, cz))).toBe(nivel);
	});

	test('las partes | la distancia, la profundidad y el tiempo', () => {
		expect([nivelPorDistancia(0), nivelPorDistancia(6), nivelPorDistancia(1000)]).toEqual([1, 2, NIVEL_MAXIMO]);
		expect([nivelPorProfundidad(0), nivelPorProfundidad(1), nivelPorProfundidad(3)]).toEqual([0, 0, 2]);
		expect([nivelPorTiempo(0), nivelPorTiempo(1e15)]).toEqual([0, 3]);
		expect(nivelDelMundo(chunk(0, 0), 1e15)).toBe(4);
		expect([limitar(0), limitar(9)]).toEqual([1, NIVEL_MAXIMO]);
	});

	test('el peligro | dos niveles cada palabra', () => {
		expect([1, 2, 3, 4, 5, 6, 7, 8].map(peligroDelNivel)).toEqual(['low', 'low', 'moderate', 'moderate', 'high', 'high', 'deadly', 'deadly']);
	});

});

describe('el nivel de una locación (NVM-2)', () => {

	/** Una locación sin construir, que no es de las del inicio y es de un nivel intermedio. */
	function lejana(): Locacion {
		for (let rx = 4; rx < 20; rx++) {
			const locacion = locacionDeLaRegion({ rx, ry: 0 });
			if (locacion && locacion.nivel > 2 && !RegionesConstruidas.estaConstruida(locacion.region)) return locacion;
		}
		throw new Error('No hay ninguna locación lejana');
	}

	/** Como si el tiempo hubiera subido el nivel de todo el mundo (ver `specs/archivo/58-amenaza-creciente.md`). */
	function conMasNivel<T>(cuanto: number, hacer: () => T): T {
		const original = Nivel.nivelDelMundo;
		const espia = jest.spyOn(Nivel, 'nivelDelMundo').mockImplementation((posicion) => limitar(original(posicion, 0) + cuanto));
		try {
			return hacer();
		} finally {
			espia.mockRestore();
		}
	}

	beforeEach(() => {
		RNG.setSemilla('niveles');
		comenzarNuevaPartida();
	});

	test('sin construir | es el del mundo en ese momento; construida, el de cuando se construyó', () => {
		const { region, nivel, centro } = lejana();
		expect(nivel).toBe(nivelDelMundo(centro));
		expect(conMasNivel(1, () => locacionDeLaRegion(region).nivel)).toBe(nivel + 1);

		conMasNivel(1, () => construirRegion(region));

		expect(locacionDeLaRegion(region).nivel).toBe(nivel + 1);
		expect(conMasNivel(3, () => locacionDeLaRegion(region).nivel)).toBe(nivel + 1);
		expect(locacionDeLaRegion(region)).toBe(locacionDeLaRegion(region));
	});

	test('las del inicio | siempre de nivel 1', () => {
		expect(conMasNivel(4, () => locacionDeLaRegion({ rx: 0, ry: -1 }).nivel)).toBe(1);
	});

	test('guardar y cargar | conserva el nivel con que se construyó', () => {
		const { region, nivel } = lejana();
		conMasNivel(2, () => construirRegion(region));
		const datos = JSON.parse(JSON.stringify(capturarPartida()));

		RegionesConstruidas.reiniciar();
		Mapa.reiniciar();
		restaurarPartida(datos);

		expect(locacionDeLaRegion(region).nivel).toBe(nivel + 2);
	});

	test('una partida de antes, que no lo guardaba | el que le daba su distancia, hasta 5', () => {
		const lejos = Array.from({ length: 30 }, (_, i) => locacionDeLaRegion({ rx: 13 + i, ry: 0 })).find((locacion) => locacion);
		expect(lejos.nivel).toBe(8);
		const cerca = lejana();
		[lejos, cerca].forEach(({ region }) => construirRegion(region));
		const datos = JSON.parse(JSON.stringify(capturarPartida()));
		datos.locaciones.forEach((region: { nivel?: number }) => delete region.nivel);

		restaurarPartida(datos);

		expect(locacionDeLaRegion(lejos.region).nivel).toBe(5);
		expect(locacionDeLaRegion(cerca.region).nivel).toBe(Math.min(5, nivelPorDistancia(cerca.distancia)));
		expect(locacionDeLaRegion({ rx: 0, ry: -1 }).nivel).toBe(1);
	});

});
