import Actor from '../../src/entidades/Actor';
import { ContadorDeInstancias } from '../../src/entidades/contadorDeInstancias';
import Definiciones from '../../src/entidades/Definiciones';
import EntidadFactory from '../../src/entidades/EntidadFactory';
import { deserializar, serializar } from '../../src/entidades/serializacion';
import { EventManager } from '../../src/utils/event-manager/eventManager';

// La fuerza del goblin de prueba: cambiarla y recargar las definiciones simula rebalancear los datos.
let mockFuerza = 6;

jest.mock('../../src/entidades/EntidadRepository', () => ({
	__esModule: true,
	default: {
		obtenerDefiniciones: () => ({
			abstractas: [],
			definiciones: [{
				id: 'goblin',
				tipo: 'ACTOR',
				nombreComp: { nombre: 'goblin' },
				renderComp: { simbolo: 'g', colorSimbolo: '#963955' },
				flags: new Set(),
				statsComp: {
					base: { STR: mockFuerza, DEX: 9, INT: 5, CUN: 9, WIS: 5, CON: 5 },
					salud: { max: 10, regeneracion: 1 },
				},
				visionComp: { rango: 9 },
				aiComp: { idle: 'randomWalk', combat: 'randomWalk', searching: 'randomWalk' },
				movimientoComp: { tipoMovimiento: 'walk' },
			}],
		}),
	},
}));

beforeEach(() => {
	mockFuerza = 6;
	Definiciones.recargar();
	EventManager.reiniciar();
	ContadorDeInstancias.reiniciar();
});

describe('instancias de actores', () => {

	test('crearEntidad | una instancia con su id propio y el id de su definición', () => {
		const primero = EntidadFactory.crearEntidad('goblin');
		const segundo = EntidadFactory.crearEntidad('goblin');

		expect(primero).toBeInstanceOf(Actor);
		expect(primero.id).toBe('goblin');
		expect(primero.idInstancia).not.toBe(segundo.idInstancia);
	});

	test('los datos de la definición | se leen a través de la instancia, sin copiarlos', () => {
		const definicion = EntidadFactory.obtenerDefinicion('goblin');
		const goblin = EntidadFactory.crearEntidad('goblin');

		expect(goblin.tipo).toBe('ACTOR');
		expect(goblin.renderComp).toBe(definicion.renderComp);
		expect(goblin.nombreComp).toBe(definicion.nombreComp);
		expect(goblin.flags).toBe(definicion.flags);
		expect(goblin.statsComp.base).toBe(definicion.statsComp.base);
		expect(goblin.visionComp.rango).toBe(9);
		expect(goblin.movimientoComp.tipoMovimiento).toBe('walk');
	});

	test('la salud | empieza en la máxima, con los datos de la definición', () => {
		expect(EntidadFactory.crearEntidad('goblin').statsComp.salud).toEqual({ max: 10, actual: 10, regeneracion: 1 });
	});

	test('dos goblins, bajarle la salud a uno | la del otro no cambia', () => {
		const herido = EntidadFactory.crearEntidad('goblin');
		const sano = EntidadFactory.crearEntidad('goblin');

		herido.statsComp.salud.actual -= 4;

		expect(herido.statsComp.salud.actual).toBe(6);
		expect(sano.statsComp.salud.actual).toBe(10);
	});

	test('el estado de la vista y del movimiento | propio de cada instancia', () => {
		const primero = EntidadFactory.crearEntidad('goblin');
		const segundo = EntidadFactory.crearEntidad('goblin');

		primero.visionComp.tilesVisibles = new Set();
		primero.movimientoComp.path = [];

		expect(segundo.visionComp.tilesVisibles).toBeUndefined();
		expect(segundo.movimientoComp.path).toBeUndefined();
		expect(primero.aiComp).not.toBe(segundo.aiComp);
	});

	test('modificar los flags de una instancia | TypeError', () => {
		const goblin = EntidadFactory.crearEntidad('goblin');

		expect(() => goblin.flags.add('OPACO')).toThrow(TypeError);
	});

	test('modificar los stats base o los datos de la definición desde una instancia | TypeError', () => {
		const goblin = EntidadFactory.crearEntidad('goblin');

		expect(() => {
			goblin.statsComp.base.STR = 99;
		}).toThrow(TypeError);
		expect(() => {
			goblin.renderComp.simbolo = 'G';
		}).toThrow(TypeError);
		expect(() => {
			(goblin as { flags: unknown }).flags = new Set();
		}).toThrow(TypeError);
	});

	test('cambiar STR en la definición | las instancias existentes ven el valor nuevo', () => {
		const goblin = EntidadFactory.crearEntidad('goblin');

		mockFuerza = 8;
		Definiciones.recargar();

		expect(goblin.statsComp.base.STR).toBe(8);
	});

});

describe('serialización', () => {

	test('serializar | solo el id de la definición, el id de instancia y el estado', () => {
		const goblin = EntidadFactory.crearEntidad('goblin');
		goblin.statsComp.salud.actual = 7;

		const datos = serializar(goblin);
		const texto = JSON.stringify(datos);

		expect(datos).toMatchObject({ definicion: 'goblin', idInstancia: goblin.idInstancia, salud: 7 });
		expect(texto).not.toContain('renderComp');
		expect(texto).not.toContain('nombreComp');
		expect(texto).not.toContain('STR');
		expect(texto).not.toContain('rango');
	});

	test('deserializar(serializar(goblin)) | misma salud, posición y estado de IA', () => {
		const goblin = EntidadFactory.crearEntidad('goblin');
		goblin.statsComp.salud.actual = 3;
		goblin.posicion = { cx: 1, cy: -2, cz: 1, tx: 4, ty: 5 };
		goblin.aiComp.proximoTurno = 42;
		goblin.aiComp.estadoActual = 'combat';
		goblin.aiComp.ultimaPosicionVista = { cx: 1, cy: -2, cz: 1, tx: 9, ty: 5 };

		const copia = deserializar(JSON.parse(JSON.stringify(serializar(goblin))));

		expect(copia).not.toBe(goblin);
		expect(copia.idInstancia).toBe(goblin.idInstancia);
		expect(copia.statsComp.salud).toEqual({ max: 10, actual: 3, regeneracion: 1 });
		expect(copia.posicion).toEqual(goblin.posicion);
		expect(copia.aiComp.proximoTurno).toBe(42);
		expect(copia.aiComp.estadoActual).toBe('combat');
		expect(copia.aiComp.ultimaPosicionVista).toEqual(goblin.aiComp.ultimaPosicionVista);
		// Los estados se arman desde la definición: el mismo tipo de estado, no el mismo objeto.
		expect(copia.aiComp.estados.idle.constructor).toBe(goblin.aiComp.estados.idle.constructor);
		expect(copia.renderComp).toBe(goblin.renderComp);
	});

	test('un cambio en la definición | se refleja en las instancias deserializadas', () => {
		const datos = serializar(EntidadFactory.crearEntidad('goblin'));

		mockFuerza = 12;
		Definiciones.recargar();

		expect(deserializar(datos).statsComp.base.STR).toBe(12);
	});

	test('deserializar con una definición que ya no existe | error que nombra el id', () => {
		expect(() => deserializar({ definicion: 'no_existe', idInstancia: 1 })).toThrow(/no_existe/);
	});

	test('deserializar | los ids de instancia nuevos no repiten el deserializado', () => {
		deserializar({ definicion: 'goblin', idInstancia: 500 });

		expect(EntidadFactory.crearEntidad('goblin').idInstancia).toBeGreaterThan(500);
	});

	test('deserializar | no ubica al actor en el mapa ni lo agrega a la cola de turnos', () => {
		deserializar({ definicion: 'goblin', idInstancia: 9 });

		expect(EventManager.obtenerCola()).toHaveLength(0);
	});

});
