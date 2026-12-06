import RNG from '../../../src/utils/RNG/RNG';

describe("randomHasta", () => {
	test("con maximo positivo | devuelve numeros random hasta el maximo", () => {
		const maximo = 5;
		for (let i = 0; i < 100; i++) {
			const rand = RNG.getRandomHasta(maximo);
			expect(rand).toBeLessThan(maximo);
		}
	});
});

describe("randomEntre", () => {
	test("con mínimo menor que el máximo | devuelve números entre mínimo y máximo", () => {
		const min = -2;
		const max = 6;
		for (let i = 0; i < 100; i++) {
			const rand = RNG.getRandomEntre(min, max);
			expect(rand).toBeGreaterThanOrEqual(min);
			expect(rand).toBeLessThan(max);
		}
	});
});

describe("getElementoRandom", () => {
	test("con array con elementos | retorna un elemento de la lista", () => {
		const lista = [1, 2, 3, 4, 5];
		for (let i = 0; i < 100; i++) {
			const rand = RNG.getElementoRandom(lista);
			expect(lista).toContain(rand);
		}
	});

	test("con set con elementos | retorna un elemento de la lista", () => {
		const lista = new Set().add([1, 2, 3, 4, 5]);
		for (let i = 0; i < 100; i++) {
			const rand = RNG.getElementoRandom(lista);
			expect(lista).toContain(rand);
		}
	});

});

/** Pide valores a todas las funciones de RNG, para comparar secuencias completas. */
function obtenerSecuencia(): unknown[] {
	return [
		RNG.getRandom(),
		RNG.getRandomHasta(100),
		RNG.getRandomEntre(-50, 50),
		RNG.getElementoRandom(['a', 'b', 'c', 'd']),
		RNG.getElementoRandom(new Set([10, 20, 30])),
		RNG.getNoise(10, 20, 0),
		RNG.getNoise(-300, 45, 2),
		...Array.from({ length: 20 }, () => RNG.getRandom()),
	];
}

describe("semilla", () => {
	test("misma semilla numérica | misma secuencia en todas las funciones", () => {
		RNG.setSemilla(1234);
		const primera = obtenerSecuencia();
		RNG.setSemilla(1234);
		const segunda = obtenerSecuencia();

		expect(segunda).toEqual(primera);
	});

	test("misma semilla de texto | misma secuencia en todas las funciones", () => {
		RNG.setSemilla("rogueworld");
		const primera = obtenerSecuencia();
		RNG.setSemilla("rogueworld");
		const segunda = obtenerSecuencia();

		expect(segunda).toEqual(primera);
	});

	test("semillas distintas | secuencias distintas", () => {
		RNG.setSemilla(1);
		const primera = obtenerSecuencia();
		RNG.setSemilla(2);
		const segunda = obtenerSecuencia();

		expect(segunda).not.toEqual(primera);
	});

	test("getNoise | no depende de cuántos números aleatorios se pidieron antes", () => {
		RNG.setSemilla(99);
		const ruidoDirecto = RNG.getNoise(7, -13, 1);
		RNG.setSemilla(99);
		for (let i = 0; i < 50; i++) {
			RNG.getRandom();
		}
		const ruidoDespues = RNG.getNoise(7, -13, 1);

		expect(ruidoDespues).toBe(ruidoDirecto);
	});

	test("obtenerSemilla | devuelve la semilla establecida", () => {
		RNG.setSemilla("hola");

		expect(RNG.obtenerSemilla()).toBe("hola");
	});

	test("sin semilla explícita | genera una, la expone y usarla reproduce la secuencia", () => {
		jest.isolateModules(() => {
			// eslint-disable-next-line @typescript-eslint/no-var-requires
			const RNGNuevo: typeof RNG = require('../../../src/utils/RNG/RNG').default;
			const semilla = RNGNuevo.obtenerSemilla();
			const primera = [RNGNuevo.getRandom(), RNGNuevo.getRandomHasta(1000), RNGNuevo.getNoise(1, 2, 3)];
			RNGNuevo.setSemilla(semilla);
			const segunda = [RNGNuevo.getRandom(), RNGNuevo.getRandomHasta(1000), RNGNuevo.getNoise(1, 2, 3)];

			expect(semilla).toBeDefined();
			expect(segunda).toEqual(primera);
		});
	});
});