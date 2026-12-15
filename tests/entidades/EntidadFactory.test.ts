import chroma from 'chroma-js';
import EntidadFactory from '../../src/entidades/EntidadFactory';
import { IdEntidad } from '../../src/types/types';
import RNG from '../../src/utils/RNG/RNG';

// EntidadFactory carga los prototipos al importarse, así que el repositorio
// tiene que estar mockeado a nivel de módulo (jest.mock se ejecuta antes que los imports).
jest.mock('../../src/entidades/EntidadRepository', () => ({
	__esModule: true,
	default: {
		obtenerDefiniciones: () => ({ abstractas: ['plantilla_prueba'], definiciones: [
			{
				id: 'grass_floor',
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
			// El mismo nombre visible que la anterior: el nombre no identifica a la entidad.
			{
				id: 'piso_pasto_seco',
				tipo: 'TERRENO',
				renderComp: {
					simbolo: ',',
					colorSimbolo: '#a0a040',
				},
				nombreComp: {
					nombre: 'grass floor',
				},
				flags: new Set(),
			},
			// Un actor con color de fondo, sin IA (no se registra en el EventManager).
			{
				id: 'goblin',
				tipo: 'ACTOR',
				renderComp: {
					simbolo: 'g',
					colorSimbolo: '#44ab60',
					colorFondo: '#358849ff',
				},
				nombreComp: {
					nombre: 'goblin',
				},
				flags: new Set(['OPACO']),
			},
		] }),
	},
}));

describe('obtenerDefinicion', () => {

	test('con id existente | devuelve la definición, siempre la misma', () => {
		const definicion = EntidadFactory.obtenerDefinicion('grass_floor');

		expect(definicion.id).toBe('grass_floor');
		expect(definicion.nombreComp.nombre).toBe('grass floor');
		expect(EntidadFactory.obtenerDefinicion('grass_floor')).toBe(definicion);
	});

	test('dos ids con el mismo nombre visible | cada id devuelve su propia definición', () => {
		const pasto = EntidadFactory.obtenerDefinicion('grass_floor');
		const seco = EntidadFactory.obtenerDefinicion('piso_pasto_seco' as IdEntidad);

		expect(pasto.id).toBe('grass_floor');
		expect(pasto.renderComp.simbolo).toBe('"');
		expect(seco.id).toBe('piso_pasto_seco');
		expect(seco.renderComp.simbolo).toBe(',');
	});

	test('la definición | congelada en profundidad, con flags que no se pueden modificar', () => {
		const definicion = EntidadFactory.obtenerDefinicion('grass_floor');

		expect(Object.isFrozen(definicion)).toBe(true);
		expect(Object.isFrozen(definicion.renderComp)).toBe(true);
		expect(() => definicion.flags.add('PISO')).toThrow(TypeError);
	});

	test('con el nombre visible en vez del id | lanza un error que lo nombra', () => {
		expect(() => EntidadFactory.obtenerDefinicion('grass floor' as IdEntidad)).toThrow('Entidad desconocida: grass floor');
	});

	test('con el id de una definición abstracta | lanza un error que dice que es abstracta', () => {
		expect(() => EntidadFactory.obtenerDefinicion('plantilla_prueba' as IdEntidad)).toThrow(/plantilla_prueba.*abstracta/);
		expect(() => EntidadFactory.crearEntidad('plantilla_prueba' as IdEntidad)).toThrow(/plantilla_prueba.*abstracta/);
	});

});

describe('crearEntidad', () => {

	test('con un id que no está en los datos | lanza un error que lo nombra', () => {
		// Un id de IDS_ENTIDADES que el repositorio mockeado no tiene.
		expect(() => EntidadFactory.crearEntidad('player')).toThrow('Entidad desconocida: player');
	});

	test('con un terreno | lanza un error: los terrenos se comparten', () => {
		expect(() => EntidadFactory.crearEntidad('grass_floor')).toThrow(/obtenerDefinicion/);
	});

	test('un actor | instancia propia, con los flags de su definición, que no se pueden modificar', () => {
		const primero = EntidadFactory.crearEntidad('goblin');
		const segundo = EntidadFactory.crearEntidad('goblin');

		expect(primero).not.toBe(segundo);
		expect(primero.flags.has('OPACO')).toBe(true);
		expect(() => primero.flags.delete('OPACO')).toThrow(TypeError);
		expect(segundo.flags.has('OPACO')).toBe(true);
	});

	test('actores con color de fondo y la misma semilla | los mismos colores que calcular la escala a mano con un número aleatorio cada uno', () => {
		RNG.setSemilla('colores');
		const colores = Array.from({ length: 20 }, () => EntidadFactory.crearEntidad('goblin').renderComp.colorFondo);

		RNG.setSemilla('colores');
		const esperados = Array.from({ length: 20 }, () => chroma.scale(['#358849ff', '#44ab60'])(RNG.getRandom() * 0.14).hex('rgba'));

		expect(colores).toEqual(esperados);
		expect(new Set(colores).size).toBeGreaterThan(1);
		expect(EntidadFactory.obtenerDefinicion('goblin').renderComp.colorFondo).toBe('#358849ff');
	});

});
