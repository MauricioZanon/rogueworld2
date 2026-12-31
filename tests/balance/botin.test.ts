import { estaRoto } from '../../src/entidades/durabilidad';
import type Item from '../../src/entidades/Item';
import { EQUIPO, Escalon } from '../materiales/escalones';
import { BotinDeLocacion, botinDeLocaciones } from './locacionesDePrueba';

/**
 * Lo que da una locación (punto 6 de `specs/archivo/65-balance-de-supervivencia.md`): el promedio de 100 de cada nivel, entre sus cofres y sus
 * enemigos. Es del proyecto `balance`: construye 800 locaciones.
 */

const LOCACIONES = 100;
const CURAN = ['healing_potion', 'bandage', 'healing_herb', 'sprig_of_yarrow', 'yarrow_poultice', 'splint', 'willow_bark', 'scroll_of_mend_wounds'];
const ESCALONES: readonly Escalon[] = ['I', 'II', 'III', 'IV'];
/** El equipo de antes de los escalones, en el suyo por lo que vale. */
const DE_ANTES: Readonly<Record<Escalon, readonly string[]>> = {
	I: ['club', 'rusty_dagger', 'spear', 'sling', 'short_bow', 'wooden_shield', 'leather_cap', 'leather_armor', 'leather_bracers', 'leather_boots', 'leather_trousers', 'hide_coat'],
	II: ['short_sword', 'long_sword', 'axe', 'chain_mail'],
	III: [],
	IV: [],
};

/** El escalón que toca en cada nivel: cambia cada dos. */
const escalonDelNivel = (nivel: number): number => Math.floor((nivel - 1) / 2);
const piezasDe = (escalon: Escalon): string[] => [...EQUIPO[escalon], ...DE_ANTES[escalon]];

/** Cuántos de esos da una locación en promedio: las piezas que se gastan, de a una y sin contar las rotas. */
function promedio(locaciones: readonly BotinDeLocacion[], cuenta: (item: Item) => number): number {
	return locaciones.reduce((total, { cofres, enemigos }) => total + [...cofres, ...enemigos].reduce((suma, item) => suma + cuenta(item), 0), 0) / locaciones.length;
}

const equipo = (ids: readonly string[]) => (item: Item): number => (item.durabilidadMaxima !== undefined && !estaRoto(item) && ids.includes(item.id) ? 1 : 0);

describe.each([1, 2, 3, 4, 5, 6, 7, 8])('una locación de nivel %d (BBT-1)', (nivel) => {

	let locaciones: BotinDeLocacion[];

	beforeAll(() => {
		locaciones = botinDeLocaciones(nivel, LOCACIONES);
	});

	test('da menos de tres consumibles que curan', () => {
		expect(promedio(locaciones, (item) => (CURAN.includes(item.id) ? item.cantidad : 0))).toBeLessThan(3);
	});

	test('da menos de una pieza de equipo de su escalón que sirva, y del siguiente, menos de una cada cinco locaciones', () => {
		const suyo = escalonDelNivel(nivel);

		expect(promedio(locaciones, equipo(piezasDe(ESCALONES[suyo])))).toBeLessThan(1);
		if (ESCALONES[suyo + 1]) expect(promedio(locaciones, equipo(piezasDe(ESCALONES[suyo + 1])))).toBeLessThan(0.2);
	});

});
