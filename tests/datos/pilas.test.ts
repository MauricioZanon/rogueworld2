import { cargarDefiniciones } from '../../src/datos/cargarDefiniciones';
import Entidad from '../../src/entidades/Entidad';
import EntidadFactory from '../../src/entidades/EntidadFactory';

/** Carga un item y, si hay, un actor, cada uno en el archivo de su tipo. */
function cargar(datosItem: Record<string, unknown>, actor?: Record<string, unknown>): Entidad[] {
	const archivos = [{ ruta: 'items.json', datos: [datosItem] }];
	if (actor) archivos.push({ ruta: 'actores.json', datos: [actor] });
	return cargarDefiniciones(archivos).definiciones;
}

function item(id: string, extra: Record<string, unknown> = {}): Record<string, unknown> {
	return {
		id,
		tipo: 'ITEM',
		nombreComp: { nombre: id },
		renderComp: { simbolo: '/', colorSimbolo: '#fff' },
		peso: 0.1,
		...extra,
	};
}

function actorCon(inicial: unknown[]): Record<string, unknown> {
	return {
		id: 'goblin',
		tipo: 'ACTOR',
		nombreComp: { nombre: 'goblin' },
		renderComp: { simbolo: 'g', colorSimbolo: '#0f0' },
		statsComp: { base: { STR: 6, DEX: 9, INT: 5, CUN: 9, WIS: 5, CON: 5 } },
		inventarioComp: { inicial },
	};
}

describe('datos de las pilas (PILD-1 a PILD-3)', () => {

	test('un item apilable con plural | lo acepta', () => {
		const [flecha] = cargar(item('flecha', { apilable: true, nombreComp: { nombre: 'arrow', plural: 'arrows' } }));

		expect(flecha.apilable).toBe(true);
		expect(flecha.nombreComp.plural).toBe('arrows');
	});

	test('apilable que no es booleano o plural vacío | error que nombra el archivo, el id y el campo', () => {
		expect(() => cargar(item('flecha', { apilable: 'si' }))).toThrow(/items\.json: flecha: apilable/);
		expect(() => cargar(item('flecha', { nombreComp: { nombre: 'arrow', plural: ' ' } }))).toThrow(/items\.json: flecha: nombreComp\.plural/);
	});

	test('inicial con ids y con { id, cantidad } de un apilable | lo acepta', () => {
		const definiciones = cargar(item('moneda', { apilable: true }), actorCon(['moneda', { id: 'moneda', cantidad: 3 }]));

		expect(definiciones[1].inventarioComp.inicial).toEqual(['moneda', { id: 'moneda', cantidad: 3 }]);
	});

	test('inicial con cantidad 2 de un item no apilable | error con el actor, el campo y el item', () => {
		expect(() => cargar(item('daga'), actorCon([{ id: 'daga', cantidad: 2 }])))
			.toThrow(/actores\.json: goblin: inventarioComp\.inicial\.0\.cantidad: .*daga.*no es apilable/);
	});

	test('inicial con cantidad 0, decimal o un campo de más | error con el campo', () => {
		const moneda = item('moneda', { apilable: true });
		expect(() => cargar(moneda, actorCon([{ id: 'moneda', cantidad: 0 }]))).toThrow(/goblin: inventarioComp\.inicial\.0\.cantidad/);
		expect(() => cargar(moneda, actorCon([{ id: 'moneda', cantidad: 1.5 }]))).toThrow(/goblin: inventarioComp\.inicial\.0\.cantidad/);
		expect(() => cargar(moneda, actorCon([{ id: 'moneda', cantidad: 2, extra: 1 }]))).toThrow(/goblin: inventarioComp\.inicial\.0/);
	});

	test('inicial con { id } de algo que no existe | error con el id', () => {
		expect(() => cargar(item('moneda'), actorCon([{ id: 'no_existe', cantidad: 1 }]))).toThrow(/goblin: inventarioComp\.inicial: .*no_existe/);
	});

});

describe('contenido de las pilas (PILD-4)', () => {

	test.each([
		['flecha', 'arrows'],
		['moneda', 'coins'],
		['piedra', 'stones'],
		['baya', 'berries'],
	])('%s | es un item apilable con plural %s', (id, plural) => {
		const definicion = EntidadFactory.obtenerDefinicion(id as never);

		expect(definicion.apilable).toBe(true);
		expect(definicion.nombreComp.plural).toBe(plural);
	});

	test('la daga | no es apilable', () => {
		expect(EntidadFactory.obtenerDefinicion('daga_oxidada').apilable).toBeFalsy();
	});

});
