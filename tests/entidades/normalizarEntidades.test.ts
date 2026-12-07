import { normalizarEntidades } from '../../src/entidades/normalizarEntidades';

/** Datos crudos mínimos de una entidad válida, como vendrían del JSON. */
function datos(nombre: string, extra: Record<string, unknown> = {}): Record<string, unknown> {
	return {
		id: 0,
		tipo: 'TERRENO',
		nombreComp: { nombre },
		renderComp: { simbolo: '.', colorSimbolo: '#fff' },
		flags: [],
		...extra,
	};
}

function actorConIA(nombre: string, combat: string): Record<string, unknown> {
	return datos(nombre, {
		tipo: 'ACTOR',
		aiComp: { idle: 'randomWalk', combat, searching: 'randomWalk' },
	});
}

describe('normalizarEntidades', () => {

	let avisos: jest.SpyInstance;

	beforeEach(() => {
		avisos = jest.spyOn(console, 'warn').mockImplementation(() => undefined);
	});

	afterEach(() => {
		avisos.mockRestore();
	});

	test('con datos válidos | convierte flags en Set y stats en números', () => {
		const [entidad] = normalizarEntidades([datos('goblin', {
			tipo: 'ACTOR',
			flags: ['OPACO'],
			statsComp: {
				base: { STR: '6', DEX: 9, INT: '5', CUN: '9', WIS: 5, CON: '5' },
				salud: { max: '10', actual: '10', regeneracion: '0.1' },
			},
		})]);

		expect(entidad.flags).toBeInstanceOf(Set);
		expect(entidad.flags.has('OPACO')).toBe(true);
		expect(entidad.statsComp.base.STR).toBe(6);
		expect(entidad.statsComp.base.INT).toBe(5);
		expect(entidad.statsComp.salud.max).toBe(10);
		expect(entidad.statsComp.salud.regeneracion).toBe(0.1);
	});

	test('con dos entidades con el mismo nombre | error que menciona el nombre', () => {
		expect(() => normalizarEntidades([datos('dirt floor'), datos('dirt floor')]))
			.toThrow(/dirt floor/);
	});

	test('con nombre vacío | error que menciona el campo', () => {
		expect(() => normalizarEntidades([datos('')])).toThrow(/nombre/);
	});

	test('con tipo inválido | error con la entidad y el campo', () => {
		expect(() => normalizarEntidades([datos('cosa', { tipo: 'PLANTA' })]))
			.toThrow(/cosa.*tipo/);
	});

	test('sin simbolo | error con la entidad y el campo', () => {
		expect(() => normalizarEntidades([datos('cosa', { renderComp: { colorSimbolo: '#fff' } })]))
			.toThrow(/cosa.*simbolo/);
	});

	test('sin colorSimbolo | error con la entidad y el campo', () => {
		expect(() => normalizarEntidades([datos('cosa', { renderComp: { simbolo: 'c' } })]))
			.toThrow(/cosa.*colorSimbolo/);
	});

	test('con un stat que no es un número | error con la entidad y el stat', () => {
		const conStatInvalido = datos('cosa', { statsComp: { base: { STR: 'abc' } } });

		expect(() => normalizarEntidades([conStatInvalido])).toThrow(/cosa.*STR/);
	});

	test('con un flag desconocido | error con la entidad y el flag', () => {
		expect(() => normalizarEntidades([datos('cosa', { flags: ['VOLADOR'] })]))
			.toThrow(/cosa.*VOLADOR/);
	});

	test('con pisoEquivalente inexistente | error con la entidad y el campo', () => {
		expect(() => normalizarEntidades([datos('pared', { pisoEquivalente: 'piso que no existe' })]))
			.toThrow(/pared.*pisoEquivalente/);
	});

	test('con pisoEquivalente existente | lo acepta', () => {
		const entidades = normalizarEntidades([datos('pared', { pisoEquivalente: 'piso' }), datos('piso')]);

		expect(entidades[0].pisoEquivalente).toBe('piso');
	});

	test('con el estado idle inexistente | error con la entidad y el estado', () => {
		const sinIdle = datos('cosa', { tipo: 'ACTOR', aiComp: { idle: 'volar', combat: 'randomWalk', searching: 'randomWalk' } });

		expect(() => normalizarEntidades([sinIdle])).toThrow(/cosa.*volar/);
	});

	test('con un estado de IA inexistente en varias entidades | un único aviso', () => {
		normalizarEntidades([actorConIA('goblin', 'meleeCombat'), actorConIA('orco', 'meleeCombat')]);

		expect(avisos).toHaveBeenCalledTimes(1);
		expect(avisos.mock.calls[0][0]).toMatch(/meleeCombat/);
	});

	test('con todos los estados de IA existentes | sin avisos', () => {
		normalizarEntidades([actorConIA('goblin', 'randomWalk')]);

		expect(avisos).not.toHaveBeenCalled();
	});

});
