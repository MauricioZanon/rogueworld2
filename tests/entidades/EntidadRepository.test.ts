import { ARCHIVOS_DE_DATOS } from '../../src/datos';
import EntidadRepository from '../../src/entidades/EntidadRepository';

// Con contextIsolation el renderer de Electron no tiene `fs`: las entidades tienen que llegar en el bundle.
jest.mock('fs', () => ({
	readFileSync: (): never => {
		throw new Error('el renderer no tiene acceso a fs');
	},
}));

describe('EntidadRepository', () => {

	test('sin acceso a fs | carga todas las definiciones de los archivos de datos (las usables y las abstractas), las facciones, los efectos, las skills, las necesidades, las recetas y las razas', () => {
		const { definiciones, abstractas, facciones, efectos, skills, necesidades, recetas, razas } = EntidadRepository.obtenerDefiniciones();
		const ids = [
			...definiciones.map((entidad) => entidad.id),
			...abstractas,
			...facciones.map((faccion) => faccion.id),
			...efectos.map((efecto) => efecto.id),
			...skills.map((skill) => skill.id),
			...necesidades.map((necesidad) => necesidad.id),
			...recetas.map((receta) => receta.id),
			...razas.map((raza) => raza.id),
		];
		const idsJson = ARCHIVOS_DE_DATOS.flatMap((archivo) => archivo.datos as { id: string }[]).map((entidad) => entidad.id);

		expect(definiciones.length).toBeGreaterThan(0);
		expect(facciones.length).toBeGreaterThan(0);
		expect(efectos.length).toBeGreaterThan(0);
		expect(skills.length).toBeGreaterThan(0);
		expect(necesidades.length).toBeGreaterThan(0);
		expect(recetas.length).toBeGreaterThan(0);
		expect(razas.length).toBeGreaterThan(0);
		expect(ids.sort()).toEqual(idsJson.sort());
	});

	test('obtenerEntidades | solo las usables, sin las abstractas', () => {
		const ids = EntidadRepository.obtenerEntidades().map((entidad) => entidad.id);

		expect(ids).toEqual(EntidadRepository.obtenerDefiniciones().definiciones.map((entidad) => entidad.id));
		expect(ids).not.toContain('humanoide');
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
