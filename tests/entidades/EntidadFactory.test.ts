import chroma from 'chroma-js';
import EntidadFactory from '../../src/entidades/EntidadFactory';
import RNG from '../../src/utils/RNG/RNG';

// EntidadFactory carga los prototipos al importarse, así que el repositorio
// tiene que estar mockeado a nivel de módulo (jest.mock se ejecuta antes que los imports).
jest.mock('../../src/entidades/EntidadRepository', () => ({
	__esModule: true,
	default: {
		obtenerEntidades: () => [
			{
				id: 0,
				tipo: 'TERRENO',
				renderComp: {
					simbolo: '"',
					colorSimbolo: '#44ab60',
					colorFondo: '#358849ff',
				},
				nombreComp: {
					nombre: 'grass floor',
				},
				flags: new Set(),
			},
		],
	},
}));

describe('crearEntidad', () => {

	test('con nombre de entidad existente - devuelve la entidad correspondiente', () => {
		const entidadCreada = EntidadFactory.crearEntidad('grass floor');

		expect(entidadCreada.nombreComp?.nombre).toBe('grass floor');
	});

	test('con un nombre que no está en el JSON | lanza un error que lo nombra', () => {
		// Un nombre de NOMBRES_ENTIDADES que el repositorio mockeado no tiene.
		expect(() => EntidadFactory.crearEntidad('goblin')).toThrow('Entidad desconocida: goblin');
	});

	// Al optimizar la generación de chunks, los colores (y el consumo de números aleatorios) no deben cambiar.
	test('20 entidades con la misma semilla | los mismos colores que calcular la escala a mano con un número aleatorio cada una', () => {
		RNG.setSemilla('colores');
		const colores = Array.from({ length: 20 }, () => EntidadFactory.crearEntidad('grass floor').renderComp.colorFondo);

		RNG.setSemilla('colores');
		const esperados = Array.from({ length: 20 }, () => chroma.scale(['#358849ff', '#44ab60'])(RNG.getRandom() * 0.14).hex('rgba'));

		expect(colores).toEqual(esperados);
		expect(new Set(colores).size).toBeGreaterThan(1);
	});

	test('después de crear entidades | el prototipo conserva su color original', () => {
		EntidadFactory.crearEntidad('grass floor');
		EntidadFactory.crearEntidad('grass floor');

		RNG.setSemilla('prototipo');
		const color = EntidadFactory.crearEntidad('grass floor').renderComp.colorFondo;
		RNG.setSemilla('prototipo');
		const esperado = chroma.scale(['#358849ff', '#44ab60'])(RNG.getRandom() * 0.14).hex('rgba');

		expect(color).toBe(esperado);
	});

});
