import EntidadFactory from '../../src/entidades/EntidadFactory';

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

});
