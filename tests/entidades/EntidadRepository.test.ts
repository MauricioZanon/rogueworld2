import EntidadRepository from '../../src/entidades/EntidadRepository';
import { NOMBRES_ENTIDADES } from '../../src/types/types';

// Con contextIsolation el renderer de Electron no tiene `fs`: las entidades tienen que llegar en el bundle.
jest.mock('fs', () => ({
	readFileSync: (): never => {
		throw new Error('el renderer no tiene acceso a fs');
	},
}));

describe('EntidadRepository', () => {

	test('sin acceso a fs | carga todas las entidades de entidades.json', () => {
		const nombres = EntidadRepository.obtenerEntidades().map((entidad) => entidad.nombreComp.nombre);

		expect([...nombres].sort()).toEqual([...NOMBRES_ENTIDADES].sort());
	});

	test('las entidades quedan normalizadas | flags como Set', () => {
		EntidadRepository.obtenerEntidades().forEach((entidad) => {
			expect(entidad.flags).toBeInstanceOf(Set);
		});
	});

	test('dos llamadas | entidades distintas, para que modificar una no cambie los prototipos', () => {
		const [primera] = EntidadRepository.obtenerEntidades();
		const [segunda] = EntidadRepository.obtenerEntidades();

		expect(primera).not.toBe(segunda);
		expect(primera.flags).not.toBe(segunda.flags);
	});

});
