import { cargarDefiniciones } from '../../src/datos/cargarDefiniciones';
import Definiciones from '../../src/entidades/Definiciones';
import Entidad from '../../src/entidades/Entidad';
import { IDS_SKILLS, RegistroDeSkills } from '../../src/entidades/skills/RegistroDeSkills';

/** Los datos de las armas a distancia, la munición y los arrojadizos (spec `specs/archivo/ataques-a-distancia.md`, punto 1). */

const SKILLS = [
	{ id: 'arcos', nombre: 'bows', descripcion: 'Bows.', aplica: 'ataque', porNivel: [{ stat: 'punteria', valor: 1 }] },
];

function item(id: string, extra: Record<string, unknown> = {}): Record<string, unknown> {
	return { id, tipo: 'ITEM', nombreComp: { nombre: id }, renderComp: { simbolo: ')', colorSimbolo: '#fff' }, peso: 1, ...extra };
}

const FLECHA = item('flecha', { apilable: true, peso: 0.02 });

function arco(disparo: Record<string, unknown>): Record<string, unknown> {
	return item('arco', { armaComp: { daño: { min: 1, max: 2 }, skill: 'arcos', disparo } });
}

const DISPARO = { daño: { min: 3, max: 7 }, alcance: 8, municion: ['flecha'] };

function cargar(items: Record<string, unknown>[]): Entidad[] {
	return cargarDefiniciones([
		{ ruta: 'skills.json', datos: SKILLS },
		{ ruta: 'items.json', datos: items as unknown[] },
	]).definiciones;
}

describe('armaComp.disparo (DSD-1)', () => {

	test('un arco con su munición | lo acepta', () => {
		const definiciones = cargar([FLECHA, arco(DISPARO)]);

		expect(definiciones[1].armaComp.disparo).toEqual(DISPARO);
	});

	test.each([
		['sin alcance', { ...DISPARO, alcance: undefined }, /armaComp\.disparo\.alcance/],
		['con alcance 1', { ...DISPARO, alcance: 1 }, /armaComp\.disparo\.alcance/],
		['sin munición', { ...DISPARO, municion: [] }, /armaComp\.disparo\.municion/],
		['sin daño', { ...DISPARO, daño: undefined }, /armaComp\.disparo\.daño/],
		['con un campo desconocido', { ...DISPARO, recarga: 2 }, /armaComp\.disparo/],
	])('%s | error de carga con su campo', (_caso, disparo, campo) => {
		expect(() => cargar([FLECHA, arco(disparo)])).toThrow(/items\.json: arco: /);
		expect(() => cargar([FLECHA, arco(disparo)])).toThrow(campo);
	});

	test('una munición que no existe | error que la nombra', () => {
		expect(() => cargar([arco(DISPARO)])).toThrow(/items\.json: arco: armaComp\.disparo\.municion\.0: no es una entidad existente: flecha/);
	});

	test('una munición que no es apilable | error que lo explica', () => {
		expect(() => cargar([item('flecha'), arco(DISPARO)])).toThrow(/items\.json: arco: armaComp\.disparo\.municion\.0: flecha no es apilable/);
	});

});

describe('arrojadizoComp (DSD-2)', () => {

	test('una piedra arrojadiza | la acepta', () => {
		const [piedra] = cargar([item('piedra', { apilable: true, arrojadizoComp: { daño: { min: 1, max: 3 } } })]);

		expect(piedra.arrojadizoComp).toEqual({ daño: { min: 1, max: 3 } });
	});

	test.each([
		['sin daño', {}],
		['con un campo desconocido', { daño: { min: 1, max: 3 }, alcance: 4 }],
	])('%s | error de carga', (_caso, arrojadizo) => {
		expect(() => cargar([item('piedra', { arrojadizoComp: arrojadizo })])).toThrow(/items\.json: piedra: arrojadizoComp/);
	});

});

describe('los datos del juego (DSD-3, DSD-4)', () => {

	test('el arco dispara flechas y la honda piedras', () => {
		expect(Definiciones.obtener('arco_corto').armaComp.disparo.municion).toEqual(['flecha']);
		expect(Definiciones.obtener('arco_corto').armaComp.skill).toBe('arcos');
		expect(Definiciones.obtener('arco_corto').armaComp.dosManos).toBe(true);
		expect(Definiciones.obtener('honda').armaComp.disparo.municion).toEqual(['piedra']);
		expect(Definiciones.obtener('honda').armaComp.skill).toBe('arrojar');
	});

	test('la piedra, la daga y la lanza se arrojan bien', () => {
		expect(Definiciones.obtener('piedra').arrojadizoComp.daño).toEqual({ min: 1, max: 3 });
		expect(Definiciones.obtener('daga_oxidada').arrojadizoComp.daño).toEqual({ min: 1, max: 4 });
		expect(Definiciones.obtener('lanza').arrojadizoComp.daño).toEqual({ min: 2, max: 7 });
	});

	test('arcos y arrojar son skills de ataque, y arrojar la usa el código', () => {
		expect(RegistroDeSkills.obtener('arcos').aplica).toBe('ataque');
		expect(RegistroDeSkills.obtener(IDS_SKILLS.arrojar).aplica).toBe('ataque');
	});

});
