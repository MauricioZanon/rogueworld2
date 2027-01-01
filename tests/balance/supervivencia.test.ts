import { simularDias } from './simuladorDeDias';

/**
 * El simulador de días (BSV-1 y BSV-2 de `specs/archivo/65-balance-de-supervivencia.md`). Las curvas, con más semillas y más días, están en
 * `curvasDeSupervivencia*.test.ts`, en el proyecto `balance`.
 */

/** Con esta semilla termina de dormir la primera noche: con otras lo despierta antes el hambre, y eso no cuenta como haber dormido. */
const UN_DIA = { semilla: 'b', dias: 2 };

test('el primer día | hace una fogata, come, bebe y duerme, y sigue vivo', () => {
	const { dias, vivo } = simularDias(UN_DIA);

	expect(vivo).toBe(true);
	expect(dias).toHaveLength(2);
	expect(dias.flatMap(({ hizo }) => hizo)).toContain('campfire');
	expect(dias.reduce((total, { comio }) => total + comio, 0)).toBeGreaterThan(0);
	expect(dias.reduce((total, { bebio }) => total + bebio, 0)).toBeGreaterThan(0);
	expect(dias.reduce((total, { durmio }) => total + durmio, 0)).toBeGreaterThan(0);
	// La primera noche termina a la mañana siguiente.
	expect(dias.map(({ dia }) => dia)).toEqual([1, 2]);
	expect(dias[0].fecha).toBe('Spring, day 15');
}, 120_000);

test('con la misma semilla | el mismo registro; con otra, otro', () => {
	const uno = simularDias({ ...UN_DIA, dias: 1 });

	expect(simularDias({ ...UN_DIA, dias: 1 })).toEqual(uno);
	expect(simularDias({ semilla: 'otra', dias: 1 })).not.toEqual(uno);
}, 120_000);
