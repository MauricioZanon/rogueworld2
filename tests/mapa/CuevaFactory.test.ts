import { crearCueva } from '../../src/mapa/builder/WorldBuilder';
import { CANTIDAD_FOGATAS } from '../../src/mapa/cueva/CuevaFactory';
import Mapa from '../../src/mapa/Mapa';
import RNG from '../../src/utils/RNG/RNG';
import { EventManager } from '../../src/utils/event-manager/eventManager';

describe('CuevaFactory', () => {

	beforeEach(() => {
		RNG.setSemilla('cueva');
		Mapa.reiniciar();
		EventManager.reiniciar();
	});

	// Antes, excavarEntrada hacía cz++ sobre la posición que recibía (B13).
	test('crear una cueva | no modifica la posición de la entrada', () => {
		const entrada = { cx: 0, cy: 0, cz: 0, tx: 12, ty: 12 };

		crearCueva(entrada);

		expect(entrada).toEqual({ cx: 0, cy: 0, cz: 0, tx: 12, ty: 12 });
	});

	test('crear una cueva | pone la bajada en la entrada y la subida, sobre un piso, un nivel más abajo', () => {
		const entrada = { cx: 0, cy: 0, cz: 0, tx: 12, ty: 12 };

		crearCueva(entrada);

		expect(Mapa.obtenerTile(entrada).feature?.flags.has('BAJADA')).toBe(true);
		const subida = Mapa.obtenerTile({ ...entrada, cz: 1 });
		expect(subida.feature?.flags.has('SUBIDA')).toBe(true);
		expect(subida.terreno.flags.has('PISO')).toBe(true);
	});

	test('crear una cueva | tiene fogatas, en pisos sin actores (LUZI-8)', () => {
		const entrada = { cx: 0, cy: 0, cz: 0, tx: 12, ty: 12 };

		crearCueva(entrada);

		const fogatas = Mapa.obtenerChunksGenerados()
			.flatMap((chunk) => chunk.obtenerTiles())
			.filter((tile) => tile.feature?.id === 'fogata');
		expect(fogatas).toHaveLength(CANTIDAD_FOGATAS);
		fogatas.forEach((tile) => {
			expect(tile.posicion.cz).toBe(1);
			expect(tile.terreno.flags.has('PISO')).toBe(true);
			expect(tile.actor).toBeNull();
		});
	});

	test.each(['cueva', 'cueva1', 'cueva2', 'cueva3', 'cueva4'])('semilla %s | un derrumbe tapa un pasillo sin salida, con la pata de cabra detrás (BARI-5)', (semilla) => {
		RNG.setSemilla(semilla);
		const entrada = { cx: 0, cy: 0, cz: 0, tx: 12, ty: 12 };

		const cueva = crearCueva(entrada);

		expect(cueva.derrumbe?.terreno.id).toBe('derrumbe');
		expect(cueva.pataDeCabra.items.map((item) => item.id)).toEqual(['pata_de_cabra', 'patron_armadura_cuero']);
		// El único vecino transitable del fondo es el derrumbe: no se llega sin despejarlo.
		const vecinos = Mapa.obtenerTilesAdyacentes(cueva.pataDeCabra.posicion)
			.filter((tile) => !tile.terreno.flags.has('INTRANSITABLE') || tile === cueva.derrumbe);
		expect(vecinos).toEqual([cueva.derrumbe]);
		expect(cueva.derrumbe.actor).toBeNull();
	});

});
