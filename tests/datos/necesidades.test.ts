import { cargarDefiniciones } from '../../src/datos/cargarDefiniciones';
import { ARCHIVOS_DE_DATOS } from '../../src/datos/index';
import { IDS_NECESIDADES } from '../../src/entidades/necesidades/RegistroDeNecesidades';

/** Los datos de las necesidades (spec `specs/archivo/15-necesidades.md`, punto 1). */

const EFECTOS = [
	{ id: 'hungry', nombre: 'hungry', descripcion: 'Tienes hambre.' },
	{ id: 'starving', nombre: 'starving', descripcion: 'Te mueres de hambre.', perjudicial: true },
	{ id: 'poisoned', nombre: 'poisoned', descripcion: 'Pierdes vida.', perjudicial: true, duracion: 20, periodico: { cada: 2, daño: 1 } },
];

function necesidad(extra: Record<string, unknown> = {}): Record<string, unknown> {
	return {
		id: 'hunger',
		nombre: 'hunger',
		normal: 'Not hungry',
		alivio: 'You are no longer hungry.',
		porMinuto: 1,
		porMinutoDurmiendo: 0.5,
		inicial: 0,
		umbrales: [
			{ desde: 360, efecto: 'hungry', aviso: 'You are hungry.' },
			{ desde: 1440, efecto: 'starving', aviso: 'You are starving.' },
		],
		muerte: { en: 2880, causa: 'starvation' },
		...extra,
	};
}

function actor(necesidades: unknown): Record<string, unknown> {
	return {
		id: 'alguien',
		tipo: 'ACTOR',
		nombreComp: { nombre: 'someone' },
		renderComp: { simbolo: 'a', colorSimbolo: '#fff' },
		necesidades,
	};
}

function item(usoComp: unknown): Record<string, unknown> {
	return {
		id: 'comida',
		tipo: 'ITEM',
		nombreComp: { nombre: 'food' },
		renderComp: { simbolo: '%', colorSimbolo: '#fff' },
		peso: 0.1,
		usoComp,
	};
}

function cargar(necesidades: unknown[], definiciones: { actores?: unknown[]; items?: unknown[] } = {}) {
	return cargarDefiniciones([
		{ ruta: 'efectos.json', datos: EFECTOS },
		{ ruta: 'necesidades.json', datos: necesidades },
		{ ruta: 'actores.json', datos: definiciones.actores ?? [] },
		{ ruta: 'items.json', datos: definiciones.items ?? [] },
	]);
}

describe('necesidades.json (NECD-1, NECD-5)', () => {

	test('los datos del juego | tienen hambre, sed, cansancio, frío y calor, con tres umbrales cada una', () => {
		const { necesidades } = cargarDefiniciones(ARCHIVOS_DE_DATOS);

		// El frío y el calor: CLIN-3 de `specs/archivo/31-clima-y-temperatura.md`.
		expect(necesidades.map(({ id }) => id)).toEqual(['hunger', 'thirst', 'fatigue', 'cold', 'heat']);
		necesidades.forEach(({ umbrales }) => expect(umbrales).toHaveLength(3));
	});

	test('los ids que usa el código | existen en los datos', () => {
		const ids = cargarDefiniciones(ARCHIVOS_DE_DATOS).necesidades.map(({ id }) => id);

		IDS_NECESIDADES.forEach((id) => expect(ids).toContain(id));
	});

	test('una necesidad válida | se carga tal cual', () => {
		const { necesidades } = cargar([necesidad()]);

		expect(necesidades).toEqual([necesidad()]);
	});

	test.each([
		['umbrales desordenados', { umbrales: [
			{ desde: 1440, efecto: 'starving', aviso: 'a' },
			{ desde: 360, efecto: 'hungry', aviso: 'b' },
		] }, /necesidades\.json: hunger: umbrales\.1\.desde/],
		['sin umbrales', { umbrales: [] }, /necesidades\.json: hunger: umbrales/],
		['la muerte antes del último umbral', { muerte: { en: 1000, causa: 'starvation' } }, /necesidades\.json: hunger: muerte\.en/],
		['porMinuto 0', { porMinuto: 0 }, /necesidades\.json: hunger: porMinuto/],
		['inicial negativo', { inicial: -1 }, /necesidades\.json: hunger: inicial/],
		['un campo desconocido', { hambre: 3 }, /necesidades\.json: hunger: /],
		['sin alivio', { alivio: undefined }, /necesidades\.json: hunger: alivio/],
	])('%s | no carga y nombra el campo', (_caso, extra, error) => {
		expect(() => cargar([necesidad(extra)])).toThrow(error);
	});

	test('un umbral con un efecto que no existe | error que lo nombra', () => {
		const datos = necesidad({ umbrales: [{ desde: 360, efecto: 'empachado', aviso: 'a' }] });

		expect(() => cargar([datos])).toThrow(/necesidades\.json: hunger: umbrales\.0\.efecto: no existe el efecto: empachado/);
	});

	test('un umbral con un efecto que vence | error: tiene que ser permanente', () => {
		const datos = necesidad({ umbrales: [{ desde: 360, efecto: 'poisoned', aviso: 'a' }] });

		expect(() => cargar([datos])).toThrow(/necesidades\.json: hunger: umbrales\.0\.efecto: poisoned tiene duracion/);
	});

	test('dos necesidades con el mismo id | error que nombra los archivos', () => {
		expect(() => cargar([necesidad(), necesidad()])).toThrow(/hunger: id repetido/);
	});

});

describe('las necesidades de los actores y lo que alivian los items (NECD-2, NECD-3)', () => {

	test('un actor con necesidades existentes | las tiene en su definición', () => {
		const { definiciones } = cargar([necesidad()], { actores: [actor(['hunger'])] });

		expect(definiciones[0].necesidades).toEqual(['hunger']);
	});

	test('un actor con una necesidad que no existe | error que la nombra', () => {
		expect(() => cargar([necesidad()], { actores: [actor(['hunger', 'no_existe'])] }))
			.toThrow(/actores\.json: alguien: necesidades\.1: no existe la necesidad: no_existe/);
	});

	test('un item que solo alimenta | carga', () => {
		const uso = { verbo: 'comer', alivia: { hunger: 60 }, tiempo: 30 };

		const { definiciones } = cargar([necesidad()], { items: [item(uso)] });

		expect(definiciones[0].usoComp).toEqual(uso);
	});

	test('un item que alivia una necesidad que no existe | error que la nombra', () => {
		expect(() => cargar([necesidad()], { items: [item({ verbo: 'comer', alivia: { no_existe: 10 } })] }))
			.toThrow(/items\.json: comida: usoComp\.alivia\.no_existe: no existe la necesidad: no_existe/);
	});

	test.each([
		['alivia 0', { verbo: 'comer', alivia: { hunger: 0 } }, /usoComp\.alivia\.hunger/],
		['tiempo 0', { verbo: 'comer', alivia: { hunger: 10 }, tiempo: 0 }, /usoComp\.tiempo/],
		['solo tiempo', { verbo: 'comer', tiempo: 10 }, /usoComp/],
	])('%s | error de carga con su campo', (_caso, uso, campo) => {
		expect(() => cargar([necesidad()], { items: [item(uso)] })).toThrow(campo);
	});

});

describe('el agua (NECD-4)', () => {

	test('el agua poco profunda y la profunda | tienen el flag AGUA', () => {
		const { definiciones } = cargarDefiniciones(ARCHIVOS_DE_DATOS);
		const porId = new Map(definiciones.map((definicion) => [definicion.id, definicion]));

		expect(porId.get('shallow_water').flags.has('AGUA')).toBe(true);
		expect(porId.get('deep_water').flags.has('AGUA')).toBe(true);
	});

});
