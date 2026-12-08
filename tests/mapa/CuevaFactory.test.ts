import { crearCueva } from '../../src/mapa/builder/WorldBuilder';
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

});
