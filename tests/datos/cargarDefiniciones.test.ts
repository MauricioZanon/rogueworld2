import { cargarDefiniciones } from '../../src/datos/cargarDefiniciones';
import Entidad from '../../src/entidades/Entidad';

const ARCHIVOS: Record<string, string> = { TERRENO: 'terrenos.json', FEATURE: 'features.json', ACTOR: 'actores.json', ITEM: 'items.json' };

/** Carga las definiciones como si estuvieran en el archivo de su tipo (`terrenos.json`...). */
function cargar(definiciones: Record<string, unknown>[]): Entidad[] {
	const porArchivo = new Map<string, unknown[]>();
	definiciones.forEach((definicion) => {
		const ruta = ARCHIVOS[definicion.tipo as string] ?? 'terrenos.json';
		porArchivo.set(ruta, [...(porArchivo.get(ruta) ?? []), definicion]);
	});
	return cargarDefiniciones([...porArchivo].map(([ruta, datos]) => ({ ruta, datos }))).definiciones;
}

/** Datos crudos mínimos de un terreno válido, como vendrían del JSON. */
function datos(id: string, extra: Record<string, unknown> = {}): Record<string, unknown> {
	return {
		id,
		tipo: 'TERRENO',
		nombreComp: { nombre: id },
		renderComp: { simbolo: '.', colorSimbolo: '#fff' },
		flags: [],
		...extra,
	};
}

function piso(id: string): Record<string, unknown> {
	return datos(id, { flags: ['PISO'] });
}

function actor(id: string, extra: Record<string, unknown> = {}): Record<string, unknown> {
	return datos(id, { tipo: 'ACTOR', ...extra });
}

function item(id: string, extra: Record<string, unknown> = {}): Record<string, unknown> {
	return datos(id, { tipo: 'ITEM', peso: 0.5, ...extra });
}

function actorConIA(id: string, combat: string): Record<string, unknown> {
	return actor(id, { aiComp: { idle: 'randomWalk', combat, searching: 'randomWalk' } });
}

const STATS = {
	base: { STR: 6, DEX: 9, INT: 5, CUN: 9, WIS: 5, CON: 5 },
	salud: { regeneracion: 0.1 },
};

describe('cargarDefiniciones', () => {

	let avisos: jest.SpyInstance;

	beforeEach(() => {
		avisos = jest.spyOn(console, 'warn').mockImplementation(() => undefined);
	});

	afterEach(() => {
		avisos.mockRestore();
	});

	describe('datos válidos', () => {

		test('convierte flags en Set y conserva los stats', () => {
			const [entidad] = cargar([actor('goblin', { flags: ['OPACO'], statsComp: STATS })]);

			expect(entidad.flags).toBeInstanceOf(Set);
			expect(entidad.flags.has('OPACO')).toBe(true);
			expect(entidad.statsComp.base.STR).toBe(6);
			expect(entidad.statsComp.salud.regeneracion).toBe(0.1);
		});

		test('sin flags | un Set vacío', () => {
			const sinFlags = datos('cosa');
			delete sinFlags.flags;

			expect(cargar([sinFlags])[0].flags).toEqual(new Set());
		});

		test('dos entidades con el mismo nombre visible y distinto id | cargan sin error', () => {
			const entidades = cargar([
				datos('piso_pasto', { nombreComp: { nombre: 'grass floor' } }),
				datos('piso_pasto_seco', { nombreComp: { nombre: 'grass floor' } }),
			]);

			expect(entidades.map((entidad) => entidad.id)).toEqual(['piso_pasto', 'piso_pasto_seco']);
		});

		test('con pisoEquivalente a un piso existente | lo acepta', () => {
			const entidades = cargar([datos('pared', { pisoEquivalente: 'piso' }), piso('piso')]);

			expect(entidades[0].pisoEquivalente).toBe('piso');
		});

		test('con el piso definido después de la pared | lo acepta igual', () => {
			expect(() => cargar([piso('piso'), datos('pared', { pisoEquivalente: 'piso' })])).not.toThrow();
			expect(() => cargar([datos('pared', { pisoEquivalente: 'piso' }), piso('piso')])).not.toThrow();
		});

	});

	describe('ids', () => {

		test('con dos entidades con el mismo id | error que menciona el id y que está repetido', () => {
			expect(() => cargar([datos('piso_tierra'), datos('piso_tierra')]))
				.toThrow(/piso_tierra.*repetido/);
		});

		test('con un id con formato inválido | error que menciona el id', () => {
			expect(() => cargar([datos('Pared Tierra')])).toThrow(/Pared Tierra/);
		});

		test('con un id numérico | error con la posición y el campo id', () => {
			expect(() => cargar([datos('x', { id: 7 })])).toThrow(/posición 0.*id/);
		});

		test('sin id | error con la posición y el campo id', () => {
			const sinId = datos('x');
			delete sinId.id;

			expect(() => cargar([sinId])).toThrow(/posición 0.*id/);
		});

	});

	describe('campos (con el id de la entidad y la ruta del campo en el error)', () => {

		test.each([
			['nombre vacío', datos('cosa', { nombreComp: { nombre: '' } }), /cosa: nombreComp\.nombre/],
			['tipo inválido', datos('cosa', { tipo: 'PLANTA' }), /cosa: tipo/],
			['sin simbolo', datos('cosa', { renderComp: { colorSimbolo: '#fff' } }), /cosa: renderComp\.simbolo/],
			['sin colorSimbolo', datos('cosa', { renderComp: { simbolo: 'c' } }), /cosa: renderComp\.colorSimbolo/],
			['un color que no es hexadecimal', datos('cosa', { renderComp: { simbolo: 'c', colorSimbolo: 'rojo' } }), /cosa: renderComp\.colorSimbolo/],
			['un stat que no es un número', actor('cosa', { statsComp: { ...STATS, base: { ...STATS.base, STR: 'abc' } } }), /cosa: statsComp\.base\.STR/],
			['un stat como texto numérico', actor('cosa', { statsComp: { ...STATS, base: { ...STATS.base, STR: '6' } } }), /cosa: statsComp\.base\.STR/],
			['un flag desconocido', datos('cosa', { flags: ['VOLADOR'] }), /cosa: flags\.0: .*VOLADOR/],
			['el estado idle inexistente', actor('cosa', { aiComp: { idle: 'volar', combat: 'randomWalk', searching: 'randomWalk' } }), /cosa: aiComp\.idle: .*volar/],
			['un campo desconocido (error de tipeo)', datos('cosa', { renderComp: { simbolo: 'c', colorSimbolo: '#fff', colrSimbolo: '#000' } }), /cosa: renderComp: .*colrSimbolo/],
			['un campo desconocido en la raíz', datos('cosa', { velocidad: 3 }), /cosa: .*velocidad/],
			['un componente que el tipo no admite', datos('cosa', { statsComp: STATS }), /cosa: .*statsComp/],
		])('con %s | error', (_caso, entidad, error) => {
			expect(() => cargar([entidad])).toThrow(error);
		});

		test('con salud.actual | error: es estado de la partida', () => {
			const conActual = actor('goblin', { statsComp: { ...STATS, salud: { actual: 10, regeneracion: 1 } } });

			expect(() => cargar([conActual])).toThrow(/goblin: statsComp\.salud\.actual: .*estado de la partida/);
		});

		test('con un statsComp vacío | error que menciona el componente', () => {
			expect(() => cargar([actor('goblin', { statsComp: {} })])).toThrow(/goblin: statsComp: .*vacío/);
		});

		test('con un visionComp vacío | error que menciona el componente', () => {
			expect(() => cargar([actor('goblin', { visionComp: {} })])).toThrow(/goblin: visionComp/);
		});

		test('con dañoDesarmado.min mayor que el max | error con el campo (COM-1)', () => {
			const combateComp = { dañoDesarmado: { min: 5, max: 2 } };

			expect(() => cargar([actor('goblin', { combateComp })])).toThrow(/goblin: combateComp.dañoDesarmado.min: .*mayor que el máximo/);
		});

		test('con armaduraNatural negativa | error con el campo', () => {
			const combateComp = { dañoDesarmado: { min: 1, max: 2 }, armaduraNatural: -1 };

			expect(() => cargar([actor('goblin', { combateComp })])).toThrow(/goblin: combateComp.armaduraNatural/);
		});

	});

	describe('referencias', () => {

		test('con pisoEquivalente inexistente | error con la entidad, el campo y el id', () => {
			expect(() => cargar([datos('pared', { pisoEquivalente: 'no_existe' })]))
				.toThrow(/pared: pisoEquivalente: .*no_existe/);
		});

		test('con pisoEquivalente igual al nombre visible de otra entidad | error: se referencia por id', () => {
			const pared = datos('pared', { pisoEquivalente: 'piso_de_tierra' });
			const pisoDeTierra = datos('piso', { flags: ['PISO'], nombreComp: { nombre: 'piso_de_tierra' } });

			expect(() => cargar([pared, pisoDeTierra])).toThrow(/pared: pisoEquivalente: .*piso_de_tierra/);
		});

		test('con pisoEquivalente a un actor | error: no es un terreno', () => {
			expect(() => cargar([datos('pared', { pisoEquivalente: 'goblin' }), actor('goblin')]))
				.toThrow(/pared: pisoEquivalente: .*goblin.*no es un terreno/);
		});

		test('con pisoEquivalente a un terreno sin el flag PISO | error: no es un piso', () => {
			const pared = datos('pared', { pisoEquivalente: 'pared_piedra' });
			const paredPiedra = datos('pared_piedra', { flags: ['OPACO', 'INTRANSITABLE'] });

			expect(() => cargar([pared, paredPiedra])).toThrow(/pared: pisoEquivalente: .*pared_piedra.*no es un piso/);
		});

		test('una puerta con abrir y cerrar entre terrenos existentes | la acepta (PUERTA-2)', () => {
			const [cerrada, abierta] = cargar([
				datos('cerrada', { flags: ['INTRANSITABLE', 'OPACO'], abrir: 'abierta' }),
				datos('abierta', { cerrar: 'cerrada' }),
			]);

			expect(cerrada.abrir).toBe('abierta');
			expect(abierta.cerrar).toBe('cerrada');
		});

		test('un actor con una facción existente | la acepta, y devuelve las facciones (FACC-2)', () => {
			const { definiciones, facciones } = cargarDefiniciones([
				{ ruta: 'actores.json', datos: [actor('goblin', { faccion: 'goblins' })] },
				{ ruta: 'facciones.json', datos: [{ id: 'goblins', nombre: 'goblins', relaciones: { jugador: -50 } }, { id: 'jugador', nombre: 'player' }] },
			]);

			expect(definiciones[0].faccion).toBe('goblins');
			expect(facciones.map((faccion) => faccion.id)).toEqual(['goblins', 'jugador']);
		});

		test('un actor con una facción inexistente | error con el actor, el campo y el id (FACC-2)', () => {
			expect(() => cargarDefiniciones([
				{ ruta: 'actores.json', datos: [actor('goblin', { faccion: 'no_existe' })] },
				{ ruta: 'facciones.json', datos: [{ id: 'goblins', nombre: 'goblins' }] },
			])).toThrow(/actores.json: goblin: faccion: .*no_existe/);
		});

		test('una relación con una facción inexistente | error con la facción y el id (FACC-2)', () => {
			expect(() => cargarDefiniciones([
				{ ruta: 'facciones.json', datos: [{ id: 'goblins', nombre: 'goblins', relaciones: { no_existe: -50 } }] },
			])).toThrow(/facciones.json: goblins: relaciones: .*no_existe/);
		});

		test('un par con valores distintos en las dos facciones | error; con el mismo, no (RB-2)', () => {
			const cargarFacciones = (datos: unknown[]): unknown => cargarDefiniciones([{ ruta: 'facciones.json', datos }]);

			expect(() => cargarFacciones([
				{ id: 'a', nombre: 'a', relaciones: { b: 10 } },
				{ id: 'b', nombre: 'b', relaciones: { a: 20 } },
			])).toThrow(/a: relaciones: b: 10 no coincide con b: relaciones: a: 20/);
			expect(() => cargarFacciones([
				{ id: 'a', nombre: 'a', relaciones: { b: 10 } },
				{ id: 'b', nombre: 'b', relaciones: { a: 10 } },
			])).not.toThrow();
		});

		test('una facción con una relación inválida, un campo desconocido o un id repetido | error (FACC-1, RB-1)', () => {
			const cargarFacciones = (datos: unknown[]): unknown => cargarDefiniciones([{ ruta: 'facciones.json', datos }]);

			expect(() => cargarFacciones([{ id: 'goblins', nombre: 'goblins', relacionPorDefecto: 'enojado' }]))
				.toThrow(/goblins: relacionPorDefecto/);
			expect(() => cargarFacciones([{ id: 'goblins', nombre: 'goblins', relaciones: { goblins: 150 } }]))
				.toThrow(/goblins: relaciones/);
			expect(() => cargarFacciones([{ id: 'goblins', nombre: 'goblins', relaciones: { goblins: 'hostil' } }]))
				.toThrow(/goblins: relaciones/);
			expect(() => cargarFacciones([{ id: 'goblins', nombre: 'goblins', actitudPorDefecto: 'hostil' }]))
				.toThrow(/goblins/);
			expect(() => cargarFacciones([{ id: 'goblins', nombre: 'goblins', colr: 'rojo' }])).toThrow(/goblins/);
			expect(() => cargarFacciones([{ id: 'goblins', nombre: 'a' }, { id: 'goblins', nombre: 'b' }]))
				.toThrow(/goblins: id repetido/);
		});

		test('un item con peso y un actor con inventario inicial de ese item | los acepta (ITEM-1, ITEM-4)', () => {
			const [daga, goblin] = cargar([
				item('daga'),
				actor('goblin', { statsComp: STATS, inventarioComp: { inicial: ['daga'] } }),
			]);

			expect(daga.peso).toBe(0.5);
			expect(goblin.inventarioComp).toEqual({ inicial: ['daga'] });
		});

		test('un item sin peso, con peso negativo o con componentes de actor | error que nombra el campo (ITEM-1)', () => {
			expect(() => cargar([item('daga', { peso: undefined })])).toThrow(/daga: peso/);
			expect(() => cargar([item('daga', { peso: -1 })])).toThrow(/daga: peso/);
			expect(() => cargar([item('daga', { statsComp: STATS })])).toThrow(/daga/);
		});

		test('un inventario inicial con un id que no es un item | error con el actor, el campo y el id (ITEM-4)', () => {
			expect(() => cargar([actor('goblin', { statsComp: STATS, inventarioComp: { inicial: ['no_existe'] } })]))
				.toThrow(/goblin: inventarioComp.inicial: .*no_existe/);
			expect(() => cargar([actor('goblin', { statsComp: STATS, inventarioComp: { inicial: ['piso'] } }), piso('piso')]))
				.toThrow(/goblin: inventarioComp.inicial: .*piso.*no es un item/);
		});

		test('con salud.max o inventarioComp.pesoMaximo | error: salen de los atributos (DER-2)', () => {
			expect(() => cargar([actor('goblin', { statsComp: { ...STATS, salud: { max: 10, regeneracion: 1 } } })]))
				.toThrow(/actores\.json: goblin: statsComp\.salud\.max: .*CON/);
			expect(() => cargar([actor('goblin', { statsComp: STATS, inventarioComp: { pesoMaximo: 10 } })]))
				.toThrow(/actores\.json: goblin: inventarioComp\.pesoMaximo: .*STR/);
		});

		test('salud o inventario sin statsComp.base | error (DER-3)', () => {
			expect(() => cargar([actor('goblin', { statsComp: { salud: { regeneracion: 1 } } })]))
				.toThrow(/goblin: statsComp\.base: .*salud/);
			expect(() => cargar([actor('goblin', { inventarioComp: { inicial: [] } })]))
				.toThrow(/goblin: statsComp\.base: .*peso/);
		});

		test('solo los atributos, sin salud ni inventario | lo acepta', () => {
			expect(cargar([actor('goblin', { statsComp: { base: STATS.base } })])[0].statsComp.base.CON).toBe(5);
		});

		test('con costoMovimiento 2 | lo acepta (AGUA-1)', () => {
			expect(cargar([datos('agua', { costoMovimiento: 2 })])[0].costoMovimiento).toBe(2);
		});

		test('con costoMovimiento menor que 1 o como texto | error que nombra el campo (AGUA-1)', () => {
			expect(() => cargar([datos('agua', { costoMovimiento: 0.5 })])).toThrow(/agua: costoMovimiento/);
			expect(() => cargar([datos('agua', { costoMovimiento: '2' })])).toThrow(/agua: costoMovimiento/);
		});

		test('con abrir inexistente | error con la entidad, el campo y el id (PUERTA-2)', () => {
			expect(() => cargar([datos('cerrada', { abrir: 'no_existe' })]))
				.toThrow(/cerrada: abrir: .*no_existe/);
		});

		test('con cerrar a una feature | error: no es un terreno (PUERTA-2)', () => {
			expect(() => cargar([datos('abierta', { cerrar: 'tumba' }), datos('tumba', { tipo: 'FEATURE' })]))
				.toThrow(/abierta: cerrar: .*tumba.*no es un terreno/);
		});

		test('con abrir a una abstracta | error (PUERTA-2)', () => {
			expect(() => cargar([datos('cerrada', { abrir: 'puerta' }), { id: 'puerta', abstracto: true, tipo: 'TERRENO' }]))
				.toThrow(/cerrada: abrir: .*puerta.*abstracta/);
		});

	});

	describe('varios errores', () => {

		test('dos errores en dos entidades distintas | un solo error que menciona los dos ids', () => {
			const conError = (): void => {
				cargar([
					datos('pared', { pisoEquivalente: 'no_existe' }),
					piso('piso'),
					actor('goblin', { statsComp: { ...STATS, base: { ...STATS.base, STR: '6' } } }),
				]);
			};

			expect(conError).toThrow(/pared: pisoEquivalente/);
			expect(conError).toThrow(/goblin: statsComp\.base\.STR/);
		});

		test('dos errores en la misma entidad | informa los dos', () => {
			const conError = (): void => {
				cargar([datos('cosa', { flags: ['VOLADOR'], renderComp: { simbolo: 'c' } })]);
			};

			expect(conError).toThrow(/VOLADOR/);
			expect(conError).toThrow(/colorSimbolo/);
		});

	});

	describe('estados de IA', () => {

		test('con un estado de IA inexistente en varias entidades | un único aviso', () => {
			cargar([actorConIA('goblin', 'rangedCombat'), actorConIA('orco', 'rangedCombat')]);

			expect(avisos).toHaveBeenCalledTimes(1);
			expect(avisos.mock.calls[0][0]).toMatch(/rangedCombat/);
		});

		test('con todos los estados de IA existentes | sin avisos', () => {
			cargar([actorConIA('goblin', 'randomWalk')]);

			expect(avisos).not.toHaveBeenCalled();
		});

	});

	describe('archivos y carpetas', () => {

		test('un archivo por tipo (terrenos.json, features.json, actores.json) | carga cada definición', () => {
			const { definiciones } = cargarDefiniciones([
				{ ruta: 'terrenos.json', datos: [piso('piso_tierra')] },
				{ ruta: 'features.json', datos: [datos('escalera', { tipo: 'FEATURE' })] },
				{ ruta: 'actores.json', datos: [actor('goblin')] },
			]);

			expect(definiciones.map(({ id, tipo }) => [id, tipo])).toEqual([
				['piso_tierra', 'TERRENO'],
				['escalera', 'FEATURE'],
				['goblin', 'ACTOR'],
			]);
		});

		test('actores.json y la carpeta actores/ a la vez | se cargan las dos, y se puede heredar entre ellas', () => {
			const { definiciones } = cargarDefiniciones([
				{ ruta: 'actores.json', datos: [actor('goblin')] },
				{ ruta: 'actores/arqueros.json', datos: [{ id: 'goblin_arquero', copiaDe: 'goblin', nombreComp: { nombre: 'arquero' } }] },
			]);

			expect(definiciones.find(({ id }) => id === 'goblin_arquero')).toMatchObject({ tipo: 'ACTOR', nombreComp: { nombre: 'arquero' } });
		});

		test('el mismo id en terrenos.json y en terrenos/ | error que nombra los dos archivos', () => {
			const archivos = [
				{ ruta: 'terrenos.json', datos: [piso('piso_tierra')] },
				{ ruta: 'terrenos/tierra.json', datos: [piso('piso_tierra')] },
			];

			expect(() => cargarDefiniciones(archivos)).toThrow(/piso_tierra: id repetido.*terrenos\.json.*terrenos\/tierra\.json/);
		});

		test('un error | nombra el archivo, además del id y el campo', () => {
			const archivos = [{ ruta: 'terrenos/tierra.json', datos: [datos('pared', { flags: ['VOLADOR'] })] }];

			expect(() => cargarDefiniciones(archivos)).toThrow(/terrenos\/tierra\.json: pared: flags\.0: .*VOLADOR/);
		});

		test('un id repetido en dos archivos | error que nombra el id y los dos archivos', () => {
			const archivos = [
				{ ruta: 'terrenos/tierra.json', datos: [piso('piso_tierra')] },
				{ ruta: 'terrenos/piedra.json', datos: [piso('piso_tierra')] },
			];

			expect(() => cargarDefiniciones(archivos)).toThrow(/piso_tierra: id repetido.*terrenos\/tierra\.json.*terrenos\/piedra\.json/);
		});

		test('un ACTOR en terrenos.json | error que nombra el archivo, el id y dónde va', () => {
			const archivos = [{ ruta: 'terrenos.json', datos: [actor('goblin')] }];

			expect(() => cargarDefiniciones(archivos)).toThrow(/terrenos\.json: goblin: tipo: .*ACTOR.*actores\.json/);
		});

		test('un ACTOR en la carpeta terrenos/ | el mismo error', () => {
			const archivos = [{ ruta: 'terrenos/tierra.json', datos: [actor('goblin')] }];

			expect(() => cargarDefiniciones(archivos)).toThrow(/terrenos\/tierra\.json: goblin: tipo: .*ACTOR.*actores\.json/);
		});

		test.each([
			['plantas.json', /plantas\.json: tipo de datos desconocido "plantas"/],
			['plantas/flores.json', /plantas\/flores\.json: tipo de datos desconocido "plantas"/],
		])('%s, un tipo de datos desconocido | error que nombra el archivo', (ruta, error) => {
			expect(() => cargarDefiniciones([{ ruta, datos: [datos('flor')] }])).toThrow(error);
		});

		test('un archivo que no es un array | error que nombra el archivo', () => {
			const archivos = [{ ruta: 'terrenos/tierra.json', datos: { id: 'piso' } as unknown as unknown[] }];

			expect(() => cargarDefiniciones(archivos)).toThrow(/terrenos\/tierra\.json: .*array/);
		});

		test('pisoEquivalente a un piso de otro archivo | lo acepta', () => {
			const archivos = [
				{ ruta: 'terrenos/paredes.json', datos: [datos('pared', { pisoEquivalente: 'piso' })] },
				{ ruta: 'terrenos/pisos.json', datos: [piso('piso')] },
			];

			expect(() => cargarDefiniciones(archivos)).not.toThrow();
		});

		test('mover una definición a otro archivo | las mismas definiciones', () => {
			const porId = (entidades: Entidad[]): Map<string, Entidad> => new Map(entidades.map((entidad) => [entidad.id, entidad]));
			const { definiciones: antes } = cargarDefiniciones([
				{ ruta: 'terrenos/tierra.json', datos: [piso('piso_tierra'), datos('pared_tierra', { pisoEquivalente: 'piso_tierra' })] },
			]);
			const { definiciones: despues } = cargarDefiniciones([
				{ ruta: 'terrenos/paredes.json', datos: [datos('pared_tierra', { pisoEquivalente: 'piso_tierra' })] },
				{ ruta: 'terrenos/pisos.json', datos: [piso('piso_tierra')] },
			]);

			expect(porId(despues)).toEqual(porId(antes));
		});

	});

});
