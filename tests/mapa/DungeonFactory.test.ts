import DungeonFactory from '../../src/mapa/dungeon/DungeonFactory';
import Mapa from '../../src/mapa/Mapa';
import RNG from '../../src/utils/RNG/RNG';

const PREFERENCIAS_HABITACION = { minimo: 12, maximo: 20, tamañoMinimo: 5, tamañoMaximo: 10 };

describe('DungeonFactory', () => {

	// Antes del arreglo, la escalera de subida podía quedar en la pared de la habitación de entrada, o fuera de ella.
	test.each(Array.from({ length: 30 }, (_, i) => `d${ i }`))('semilla %s | la escalera de subida queda sobre un piso, dentro de la habitación de entrada', (semilla) => {
		RNG.setSemilla(semilla);
		Mapa.reiniciar();
		const entrada = { cx: 0, cy: 0, cz: 0, tx: 12, ty: 12 };
		const factory = new DungeonFactory({ posicionEntrada: { ...entrada }, preferenciasHabitacion: PREFERENCIAS_HABITACION });

		factory.crearDungeon();

		const subida = Mapa.obtenerTile({ ...entrada, cz: 1 });
		expect(subida.feature?.flags.has('SUBIDA')).toBe(true);
		expect(subida.terreno.flags.has('PISO')).toBe(true);
		expect(factory.habitaciones[0].pisos.has(subida)).toBe(true);
		expect(factory.habitaciones[0].paredes.has(subida)).toBe(false);
		expect(Mapa.obtenerTile(entrada).feature?.flags.has('BAJADA')).toBe(true);
	});

	test('con espacio de sobra | crea entre el mínimo y el máximo de habitaciones', () => {
		RNG.setSemilla('habitaciones');
		Mapa.reiniciar();
		const factory = new DungeonFactory({ posicionEntrada: { cx: 0, cy: 0, cz: 0, tx: 12, ty: 12 }, preferenciasHabitacion: PREFERENCIAS_HABITACION });

		factory.crearDungeon();

		expect(factory.habitaciones.length).toBeGreaterThanOrEqual(PREFERENCIAS_HABITACION.minimo);
		expect(factory.habitaciones.length).toBeLessThanOrEqual(PREFERENCIAS_HABITACION.maximo);
	});

});
