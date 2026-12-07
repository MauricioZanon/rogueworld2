import { ContadorDeInstancias } from '../../src/entidades/contadorDeInstancias';
import EntidadFactory from '../../src/entidades/EntidadFactory';
import { crearChunk } from '../../src/mapa/builder/ChunkFactory';
import RNG from '../../src/utils/RNG/RNG';

afterEach(() => jest.restoreAllMocks());

describe('generar chunks', () => {

	test('en la superficie y en el subsuelo | no crea ninguna instancia', () => {
		RNG.setSemilla('sin clones');
		const crearEntidad = jest.spyOn(EntidadFactory, 'crearEntidad');
		const siguienteId = jest.spyOn(ContadorDeInstancias, 'siguiente');

		crearChunk({ cx: 0, cy: 0, cz: 0 });
		crearChunk({ cx: 5, cy: -1, cz: 1 });

		expect(crearEntidad).not.toHaveBeenCalled();
		expect(siguienteId).not.toHaveBeenCalled();
	});

});
