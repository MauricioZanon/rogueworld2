import { cargarDefiniciones } from '../../src/datos/cargarDefiniciones';
import { combinar, resolverHerencia } from '../../src/datos/herencia';
import Entidad from '../../src/entidades/Entidad';

describe('combinar', () => {

	test('objetos | se combinan en profundidad', () => {
		const padre = { renderComp: { simbolo: 'g', colorSimbolo: '#963955' }, visionComp: { rango: 9 } };
		const hijo = { renderComp: { colorSimbolo: '#00ff00' } };

		expect(combinar(padre, hijo)).toEqual({
			renderComp: { simbolo: 'g', colorSimbolo: '#00ff00' },
			visionComp: { rango: 9 },
		});
	});

	test('arrays | reemplazan a los del padre', () => {
		expect(combinar({ flags: ['OPACO', 'INTRANSITABLE'] }, { flags: ['OPACO'] })).toEqual({ flags: ['OPACO'] });
		expect(combinar({ flags: ['OPACO'] }, { flags: [] })).toEqual({ flags: [] });
	});

	test('valores simples | reemplazan a los del padre', () => {
		expect(combinar({ tipo: 'ACTOR', nivel: 1 }, { nivel: 2 })).toEqual({ tipo: 'ACTOR', nivel: 2 });
	});

	test('no modifica al padre ni al hijo', () => {
		const padre = { renderComp: { simbolo: 'g' }, flags: ['OPACO'] };
		const hijo = { renderComp: { colorSimbolo: '#fff' } };

		const resultado = combinar(padre, hijo) as { renderComp: Record<string, string> };
		resultado.renderComp.simbolo = 'x';

		expect(padre).toEqual({ renderComp: { simbolo: 'g' }, flags: ['OPACO'] });
		expect(hijo).toEqual({ renderComp: { colorSimbolo: '#fff' } });
	});

});

describe('resolverHerencia', () => {

	test('hijo definido antes que su padre | se resuelve igual', () => {
		const { resueltas, errores } = resolverHerencia([
			{ id: 'b', copiaDe: 'a', y: 2 },
			{ id: 'a', x: 1 },
		]);

		expect(errores).toEqual([]);
		expect(resueltas[0]).toEqual({ id: 'b', x: 1, y: 2 });
	});

	test('varios niveles | hereda de toda la cadena', () => {
		const { resueltas } = resolverHerencia([
			{ id: 'c', copiaDe: 'b', z: 3 },
			{ id: 'b', copiaDe: 'a', y: 2 },
			{ id: 'a', x: 1, y: 1 },
		]);

		expect(resueltas[0]).toEqual({ id: 'c', x: 1, y: 2, z: 3 });
	});

	test('el resultado | sin copiaDe ni abstracto, y marca las abstractas', () => {
		const { resueltas, abstractas } = resolverHerencia([
			{ id: 'base', abstracto: true, x: 1 },
			{ id: 'hijo', copiaDe: 'base' },
		]);

		expect(resueltas).toEqual([{ id: 'base', x: 1 }, { id: 'hijo', x: 1 }]);
		expect(abstractas).toEqual([true, false]);
	});

	test('un ciclo | error con la cadena completa', () => {
		const { errores } = resolverHerencia([
			{ id: 'a', copiaDe: 'b' },
			{ id: 'b', copiaDe: 'a' },
		]);

		expect(errores.map((error) => error.mensaje).join('\n')).toContain('a → b → a');
	});

	test('una definición que se copia a sí misma | error con la cadena', () => {
		const { errores } = resolverHerencia([{ id: 'a', copiaDe: 'a' }]);

		expect(errores[0].mensaje).toContain('a → a');
	});

	test('un padre inexistente | error con los dos ids', () => {
		const { errores, resueltas } = resolverHerencia([{ id: 'hijo', copiaDe: 'no_existe' }]);

		expect(errores).toEqual([{ indice: 0, mensaje: expect.stringMatching(/copiaDe: .*no_existe/) }]);
		expect(resueltas[0]).toBeNull();
	});

	test('el hijo de un padre con error | no agrega otro error', () => {
		const { errores, resueltas } = resolverHerencia([
			{ id: 'nieto', copiaDe: 'hijo' },
			{ id: 'hijo', copiaDe: 'no_existe' },
		]);

		expect(errores).toHaveLength(1);
		expect(errores[0].indice).toBe(1);
		expect(resueltas[0]).toBeNull();
	});

});

describe('herencia al cargar las definiciones', () => {

	const GOBLIN = {
		id: 'goblin',
		tipo: 'ACTOR',
		nombreComp: { nombre: 'goblin' },
		renderComp: { simbolo: 'g', colorSimbolo: '#963955' },
		flags: [],
		statsComp: {
			base: { STR: 6, DEX: 9, INT: 5, CUN: 9, WIS: 5, CON: 5 },
			salud: { max: 10, regeneracion: 1 },
		},
	};
	const ARQUERO = { id: 'goblin_arquero', copiaDe: 'goblin', renderComp: { colorSimbolo: '#3c8f3c' } };

	function porId(entidades: Entidad[]): Map<string, Entidad> {
		return new Map(entidades.map((entidad) => [entidad.id, entidad]));
	}

	test('goblin_arquero | tiene los stats del goblin y su propio color', () => {
		const arquero = porId(cargarDefiniciones([{ ruta: 'actores/goblins.json', datos: [GOBLIN, ARQUERO] }]).definiciones).get('goblin_arquero');

		expect(arquero.statsComp).toEqual(GOBLIN.statsComp);
		expect(arquero.renderComp).toEqual({ simbolo: 'g', colorSimbolo: '#3c8f3c' });
		expect(arquero.nombreComp.nombre).toBe('goblin');
	});

	test('cambiar un stat en el padre | cambia el de los hijos que no lo redefinen', () => {
		const fuerte = { ...GOBLIN, statsComp: { ...GOBLIN.statsComp, base: { ...GOBLIN.statsComp.base, STR: 8, DEX: 2 } } };
		const conDestreza = { ...ARQUERO, statsComp: { base: { DEX: 12 } } };

		const arquero = porId(cargarDefiniciones([{ ruta: 'actores/goblins.json', datos: [fuerte, conDestreza] }]).definiciones).get('goblin_arquero');

		expect(arquero.statsComp.base.STR).toBe(8);
		expect(arquero.statsComp.base.DEX).toBe(12);
	});

	test('flags del hijo | reemplazan a los del padre', () => {
		const pared = {
			id: 'pared', tipo: 'TERRENO', nombreComp: { nombre: 'pared' },
			renderComp: { simbolo: '#', colorSimbolo: '#fff' }, flags: ['OPACO', 'INTRANSITABLE'],
		};
		const vidrio = { id: 'vidrio', copiaDe: 'pared', flags: ['OPACO'] };

		const resultado = porId(cargarDefiniciones([{ ruta: 'terrenos/paredes.json', datos: [pared, vidrio] }]).definiciones);

		expect([...resultado.get('vidrio').flags]).toEqual(['OPACO']);
	});

	test('hijo definido antes que su padre, en otro archivo | se resuelve igual', () => {
		const { definiciones } = cargarDefiniciones([
			{ ruta: 'actores/arqueros.json', datos: [ARQUERO] },
			{ ruta: 'actores/goblins.json', datos: [GOBLIN] },
		]);

		expect(porId(definiciones).get('goblin_arquero').statsComp).toEqual(GOBLIN.statsComp);
	});

	test('una abstracta | no está entre las definiciones, pero sí entre las abstractas', () => {
		const humanoide = { id: 'humanoide', abstracto: true, tipo: 'ACTOR', movimientoComp: { tipoMovimiento: 'walk' } };
		const goblin = { ...GOBLIN, copiaDe: 'humanoide' };

		const { definiciones, abstractas } = cargarDefiniciones([{ ruta: 'actores/goblins.json', datos: [humanoide, goblin] }]);

		expect(definiciones.map((definicion) => definicion.id)).toEqual(['goblin']);
		expect(abstractas).toEqual(['humanoide']);
		expect(definiciones[0].movimientoComp).toEqual({ tipoMovimiento: 'walk' });
	});

	test('las definiciones resueltas | no tienen copiaDe ni abstracto', () => {
		const humanoide = { id: 'humanoide', abstracto: true, tipo: 'ACTOR' };
		const { definiciones } = cargarDefiniciones([{ ruta: 'actores/goblins.json', datos: [humanoide, { ...GOBLIN, copiaDe: 'humanoide' }, ARQUERO] }]);

		definiciones.forEach((definicion) => {
			expect(definicion).not.toHaveProperty('copiaDe');
			expect(definicion).not.toHaveProperty('abstracto');
		});
	});

	test('el hijo de una abstracta al que le falta renderComp.simbolo | error que nombra al hijo', () => {
		const base = { id: 'base', abstracto: true, tipo: 'ACTOR', renderComp: { colorSimbolo: '#fff' } };
		const hijo = { id: 'incompleto', copiaDe: 'base', nombreComp: { nombre: 'x' } };

		expect(() => cargarDefiniciones([{ ruta: 'actores/prueba.json', datos: [base, hijo] }]))
			.toThrow(/incompleto: renderComp\.simbolo/);
	});

	test('una abstracta con un campo desconocido | error, aunque esté incompleta', () => {
		const base = { id: 'base', abstracto: true, tipo: 'ACTOR', renderComp: { colrSimbolo: '#fff' } };

		expect(() => cargarDefiniciones([{ ruta: 'actores/prueba.json', datos: [base] }])).toThrow(/base: renderComp: .*colrSimbolo/);
	});

	test('un ciclo | error con el archivo y la cadena', () => {
		const a = { ...GOBLIN, id: 'a', copiaDe: 'b' };
		const b = { ...GOBLIN, id: 'b', copiaDe: 'a' };

		expect(() => cargarDefiniciones([{ ruta: 'actores/ciclo.json', datos: [a, b] }])).toThrow(/actores\/ciclo\.json: a: copiaDe: .*a → b → a/);
	});

	test('un padre inexistente | error con los dos ids', () => {
		expect(() => cargarDefiniciones([{ ruta: 'actores/goblins.json', datos: [ARQUERO] }]))
			.toThrow(/goblin_arquero: copiaDe: .*goblin/);
	});

	test('pisoEquivalente a una abstracta | error', () => {
		const pisoBase = { id: 'piso_base', abstracto: true, tipo: 'TERRENO', flags: ['PISO'] };
		const pared = {
			id: 'pared', tipo: 'TERRENO', nombreComp: { nombre: 'pared' },
			renderComp: { simbolo: '#', colorSimbolo: '#fff' }, pisoEquivalente: 'piso_base',
		};

		expect(() => cargarDefiniciones([{ ruta: 'terrenos/prueba.json', datos: [pisoBase, pared] }]))
			.toThrow(/pared: pisoEquivalente: .*piso_base.*abstracta/);
	});

});
