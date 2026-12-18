import { cargarDefiniciones } from '../../src/datos/cargarDefiniciones';
import Entidad from '../../src/entidades/Entidad';

/** Los datos de uso de los items (spec `specs/archivo/11-usar-items.md`, punto 1): `usoComp`. */

const EFECTOS = [
	{ id: 'poisoned', nombre: 'poisoned', descripcion: 'Pierdes vida.', perjudicial: true, duracion: 20, periodico: { cada: 2, daño: 1 } },
	{ id: 'well_fed', nombre: 'saciado', descripcion: 'Recuperas vida.', duracion: 120, periodico: { cada: 10, curacion: 1 } },
];

/** Carga los items junto con los efectos de prueba. */
function cargar(items: Record<string, unknown>[]): Entidad[] {
	return cargarDefiniciones([
		{ ruta: 'efectos.json', datos: EFECTOS },
		{ ruta: 'items.json', datos: items as unknown[] },
	]).definiciones;
}

function item(id: string, usoComp: unknown): Record<string, unknown> {
	return {
		id,
		tipo: 'ITEM',
		nombreComp: { nombre: id },
		renderComp: { simbolo: '!', colorSimbolo: '#fff' },
		peso: 0.5,
		usoComp,
	};
}

describe('usoComp (USOD-1, USOD-3)', () => {

	test('un item que cura, aplica un efecto y quita otro | lo acepta tal cual', () => {
		const uso = { verbo: 'beber', curacion: 5, efectos: ['well_fed'], quitaEfectos: ['poisoned'] };

		const [pocion] = cargar([item('pocion', uso)]);

		expect(pocion.usoComp).toEqual(uso);
	});

	test.each([
		['sin curacion, efectos ni quitaEfectos', { verbo: 'comer' }, /usoComp/],
		['con las listas vacías', { verbo: 'comer', efectos: [], quitaEfectos: [] }, /usoComp/],
		['con un verbo desconocido', { verbo: 'lamer', curacion: 1 }, /usoComp\.verbo/],
		['con una curacion de 0', { verbo: 'beber', curacion: 0 }, /usoComp\.curacion/],
		['con un campo desconocido', { verbo: 'beber', curacion: 1, cura: 2 }, /usoComp/],
	])('%s | error de carga con su campo', (_caso, uso, campo) => {
		expect(() => cargar([item('raro', uso)])).toThrow(/items\.json: raro: /);
		expect(() => cargar([item('raro', uso)])).toThrow(campo);
	});

});

describe('los efectos de usoComp tienen que existir (USOD-2)', () => {

	test('un efecto que no existe en efectos | error que lo nombra', () => {
		expect(() => cargar([item('bread', { verbo: 'comer', efectos: ['well_fed', 'empachado'] })]))
			.toThrow(/items\.json: bread: usoComp\.efectos\.1: no existe el efecto: empachado/);
	});

	test('un efecto que no existe en quitaEfectos | error que lo nombra', () => {
		expect(() => cargar([item('antidote', { verbo: 'beber', quitaEfectos: ['peste'] })]))
			.toThrow(/items\.json: antidote: usoComp\.quitaEfectos\.0: no existe el efecto: peste/);
	});

});
