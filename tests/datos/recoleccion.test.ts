import { cargarDefiniciones } from '../../src/datos/cargarDefiniciones';
import { CUALIDADES } from '../../src/entidades/cualidades';
import Definiciones from '../../src/entidades/Definiciones';
import EntidadFactory from '../../src/entidades/EntidadFactory';
import { IDS_SKILLS } from '../../src/entidades/skills/RegistroDeSkills';
import { experienciaParaNivel } from '../../src/entidades/skills/niveles';
import { Stats } from '../../src/entidades/stats/stats';
import { EventManager } from '../../src/utils/event-manager/eventManager';

/** Los datos de las herramientas y los recursos (spec `specs/archivo/17-herramientas-y-recoleccion.md`, punto 1). */

const RENDER = { simbolo: 'x', colorSimbolo: '#ffffff' };

function item(campos: Record<string, unknown>): Record<string, unknown> {
	return { id: 'cosa', tipo: 'ITEM', nombreComp: { nombre: 'cosa' }, renderComp: RENDER, peso: 1, ...campos };
}

function terreno(campos: Record<string, unknown>): Record<string, unknown> {
	return { id: 'suelo', tipo: 'TERRENO', nombreComp: { nombre: 'suelo' }, renderComp: RENDER, ...campos };
}

function feature(campos: Record<string, unknown>): Record<string, unknown> {
	return { id: 'mata', tipo: 'FEATURE', nombreComp: { nombre: 'mata' }, renderComp: RENDER, ...campos };
}

const RECURSO = { accion: 'Pick the thing', gerundio: 'Picking the thing', tiempo: 10, da: [] as unknown[] };

beforeEach(() => {
	EventManager.reiniciar();
});

describe('las cualidades de las herramientas (RECD-1)', () => {

	test('las cualidades | son cortar, talar, cavar, las de forzar cerraduras, martillar, hervir, carnear, coser, aserrar y pescar, con su verbo', () => {
		expect(Object.keys(CUALIDADES)).toEqual(['CORTAR', 'TALAR', 'CAVAR', 'GANZUA', 'HACER_PALANCA', 'MARTILLAR', 'HERVIR', 'CARNEAR', 'COSER', 'ASERRAR', 'PESCAR']);
		expect(CUALIDADES.MARTILLAR.verbo).toBe('hammer');
		expect(CUALIDADES.GANZUA.verbo).toBe('pick the lock');
		expect(CUALIDADES.HACER_PALANCA.verbo).toBe('pry');
		expect(CUALIDADES.TALAR.verbo).toBe('chop');
		expect(CUALIDADES.CAVAR.verbo).toBe('dig');
		expect(CUALIDADES.CORTAR.verbo).toBe('cut');
	});

	test.each([
		['axe', { TALAR: 2, CORTAR: 1 }],
		['pickaxe', { CAVAR: 2 }],
		['shovel', { CAVAR: 1 }],
		['rusty_dagger', { CORTAR: 1, CARNEAR: 1 }],
		['short_sword', { CORTAR: 1, CARNEAR: 1 }],
		['long_sword', { CORTAR: 1 }],
	])('%s | tiene sus cualidades', (id, cualidades) => {
		expect(Definiciones.obtener(id).cualidades).toEqual(cualidades);
	});

	test('un item con cualidades válidas | carga', () => {
		expect(() => cargarDefiniciones([{ ruta: 'items.json', datos: [item({ cualidades: { CAVAR: 3 } })] }])).not.toThrow();
	});

	test.each([
		['una cualidad desconocida', { SERRAR: 1 }, /cosa: cualidades/],
		['nivel 0', { TALAR: 0 }, /cosa: cualidades\.TALAR/],
		['un nivel con decimales', { TALAR: 1.5 }, /cosa: cualidades\.TALAR/],
	])('un item con %s | no carga', (_caso, cualidades, error) => {
		expect(() => cargarDefiniciones([{ ruta: 'items.json', datos: [item({ cualidades })] }])).toThrow(error);
	});

});

describe('los recursos de los terrenos y las features (RECD-2, RECD-3)', () => {

	test('un recurso válido en una feature | carga', () => {
		const recoleccion = { ...RECURSO, herramienta: { cualidad: 'CORTAR', nivel: 1 }, da: [{ id: 'cosa', cantidad: { min: 1, max: 3 } }], queda: 'mata_pelada' };
		const datos = [feature({ recoleccion }), feature({ id: 'mata_pelada' })];

		expect(() => cargarDefiniciones([
			{ ruta: 'features.json', datos },
			{ ruta: 'items.json', datos: [item({ apilable: true })] },
		])).not.toThrow();
	});

	test('una feature sin queda | carga (desaparece al recolectarla)', () => {
		expect(() => cargarDefiniciones([{ ruta: 'features.json', datos: [feature({ recoleccion: RECURSO })] }])).not.toThrow();
	});

	test('un terreno sin queda con pisoEquivalente | carga (queda en su piso)', () => {
		const datos = [terreno({ recoleccion: RECURSO, pisoEquivalente: 'piso_x' }), terreno({ id: 'piso_x', flags: ['PISO'] })];

		expect(() => cargarDefiniciones([{ ruta: 'terrenos.json', datos }])).not.toThrow();
	});

	test.each([
		['sin tiempo', { accion: 'a', gerundio: 'b', da: [] }, /mata: recoleccion\.tiempo/],
		['sin accion', { gerundio: 'b', tiempo: 5, da: [] }, /mata: recoleccion\.accion/],
		['una cualidad desconocida', { ...RECURSO, herramienta: { cualidad: 'SERRAR', nivel: 1 } }, /mata: recoleccion\.herramienta\.cualidad/],
		['un nivel 0', { ...RECURSO, herramienta: { cualidad: 'TALAR', nivel: 0 } }, /mata: recoleccion\.herramienta\.nivel/],
		['un mínimo mayor que el máximo', { ...RECURSO, da: [{ id: 'stone', cantidad: { min: 3, max: 1 } }] }, /mata: recoleccion\.da\.0\.cantidad/],
		['un item que no existe', { ...RECURSO, da: [{ id: 'no_existe' }] }, /mata: recoleccion\.da\.0\.id: no es una entidad existente: no_existe/],
		['un queda que no existe', { ...RECURSO, queda: 'no_existe' }, /mata: recoleccion\.queda: no es una entidad existente: no_existe/],
		['un queda que es un terreno', { ...RECURSO, queda: 'dirt_floor' }, /mata: recoleccion\.queda: dirt_floor no es un feature/],
	])('una feature con un recurso %s | no carga', (_caso, recoleccion, error) => {
		expect(() => cargarDefiniciones([
			{ ruta: 'features.json', datos: [feature({ recoleccion })] },
			{ ruta: 'terrenos.json', datos: [terreno({ id: 'dirt_floor' })] },
			{ ruta: 'items.json', datos: [item({ id: 'stone', apilable: true })] },
		])).toThrow(error);
	});

	test('más de uno de un item no apilable | no carga', () => {
		const recoleccion = { ...RECURSO, da: [{ id: 'cosa', cantidad: { min: 1, max: 2 } }] };

		expect(() => cargarDefiniciones([
			{ ruta: 'features.json', datos: [feature({ recoleccion })] },
			{ ruta: 'items.json', datos: [item({})] },
		])).toThrow(/mata: recoleccion\.da\.0\.cantidad: cosa no es apilable/);
	});

	test('un terreno con un recurso sin queda ni pisoEquivalente | no carga', () => {
		expect(() => cargarDefiniciones([{ ruta: 'terrenos.json', datos: [terreno({ recoleccion: RECURSO })] }]))
			.toThrow(/suelo: recoleccion\.queda: falta/);
	});

	test('un terreno con un queda que es una feature | no carga', () => {
		const datos = [terreno({ recoleccion: { ...RECURSO, queda: 'mata' } })];

		expect(() => cargarDefiniciones([{ ruta: 'terrenos.json', datos }, { ruta: 'features.json', datos: [feature({})] }]))
			.toThrow(/suelo: recoleccion\.queda: mata no es un terreno/);
	});

});

describe('la skill y el ritmo de recolección (RECD-4)', () => {

	test('la skill recoleccion | existe, aplica siempre y da +10 al ritmo por nivel', () => {
		expect(IDS_SKILLS.recoleccion).toBe('gathering');
	});

	test('el jugador | recolecta al 100 %; con la skill en el nivel 2, al 120 %', () => {
		const jugador = EntidadFactory.crearEntidad('player');

		expect(Stats.valor(jugador, 'ritmoDeRecoleccion')).toBe(100);

		jugador.skills = { gathering: experienciaParaNivel(2) };

		expect(Stats.valor(jugador, 'ritmoDeRecoleccion')).toBe(120);
	});

});
