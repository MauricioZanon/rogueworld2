import { cargarDefiniciones } from '../../src/datos/cargarDefiniciones';
import Definiciones from '../../src/entidades/Definiciones';
import EntidadFactory from '../../src/entidades/EntidadFactory';
import HuirAI from '../../src/entidades/AI-states/HuirAI';
import { itemEn } from '../../src/entidades/equipo';
import { EventManager } from '../../src/utils/event-manager/eventManager';

/** Los datos de la IA ampliada (spec `specs/archivo/ia-ampliada.md`, punto 1). */

function actor(aiComp: Record<string, unknown>): Record<string, unknown> {
	return {
		id: 'cosa',
		tipo: 'ACTOR',
		nombreComp: { nombre: 'cosa' },
		renderComp: { simbolo: 'c', colorSimbolo: '#ffffff' },
		aiComp: { idle: 'randomWalk', combat: 'meleeCombat', searching: 'searching', ...aiComp },
	};
}

function cargar(aiComp: Record<string, unknown>): unknown {
	return cargarDefiniciones([{ ruta: 'actores.json', datos: [actor(aiComp)] }]);
}

beforeEach(() => {
	EventManager.reiniciar();
});

describe('huyeConVida y radioDeAviso (IAD-1)', () => {

	test('valores válidos | los acepta', () => {
		expect(() => cargar({ huyeConVida: 0.3, radioDeAviso: 8 })).not.toThrow();
	});

	test.each([
		['huyeConVida 0', { huyeConVida: 0 }, /cosa: aiComp\.huyeConVida/],
		['huyeConVida 1', { huyeConVida: 1 }, /cosa: aiComp\.huyeConVida/],
		['huyeConVida como texto', { huyeConVida: '0.3' }, /cosa: aiComp\.huyeConVida/],
		['radioDeAviso 0', { radioDeAviso: 0 }, /cosa: aiComp\.radioDeAviso/],
		['radioDeAviso no entero', { radioDeAviso: 2.5 }, /cosa: aiComp\.radioDeAviso/],
		['un campo desconocido', { huyeConvida: 0.3 }, /cosa: aiComp: .*huyeConvida/],
	])('con %s | error con su campo', (_caso, aiComp, error) => {
		expect(() => cargar(aiComp)).toThrow(error);
	});

	test.each(['huir', 'aDistancia', 'curandero'])('el estado %s | existe', (estado) => {
		expect(() => cargar({ idle: estado, combat: estado })).not.toThrow();
	});

});

describe('el contenido (IAD-2, IAD-3)', () => {

	test('el goblin | huye con el 30 % y avisa a 8 tiles', () => {
		const { aiComp } = Definiciones.obtener('goblin') as unknown as { aiComp: Record<string, unknown> };

		expect(aiComp.huyeConVida).toBe(0.3);
		expect(aiComp.radioDeAviso).toBe(8);
	});

	test.each(['esqueleto', 'zombi'])('el %s | no huye ni avisa', (id) => {
		const { aiComp } = Definiciones.obtener(id) as unknown as { aiComp: Record<string, unknown> };

		expect(aiComp.huyeConVida).toBeUndefined();
		expect(aiComp.radioDeAviso).toBeUndefined();
	});

	test('el arquero goblin | el arco puesto, 12 flechas y la daga, y pelea a distancia', () => {
		const arquero = EntidadFactory.crearEntidad('goblin_arquero');

		expect(arquero.faccion).toBe('goblins');
		expect(itemEn(arquero, 'manoPrincipal').idDefinicion).toBe('arco_corto');
		expect(arquero.inventarioComp.items.find((item) => item.idDefinicion === 'flecha').cantidad).toBe(12);
		expect(arquero.inventarioComp.items.some((item) => item.idDefinicion === 'daga_oxidada')).toBe(true);
		expect((Definiciones.obtener('goblin_arquero') as unknown as { aiComp: Record<string, unknown> }).aiComp)
			.toMatchObject({ combat: 'aDistancia', huyeConVida: 0.3, radioDeAviso: 8 });
	});

	test('el chamán goblin | la honda puesta, 10 piedras y 3 hierbas, y cura', () => {
		const chaman = EntidadFactory.crearEntidad('goblin_chaman');

		expect(itemEn(chaman, 'manoPrincipal').idDefinicion).toBe('honda');
		expect(chaman.inventarioComp.items.find((item) => item.idDefinicion === 'piedra').cantidad).toBe(10);
		expect(chaman.inventarioComp.items.find((item) => item.idDefinicion === 'hierba_curativa').cantidad).toBe(3);
		// Desde el punto 38, un mago (MAGN-5 de `specs/archivo/contenido-magico.md`): cura como el curandero.
		expect((Definiciones.obtener('goblin_chaman') as unknown as { aiComp: Record<string, unknown> }).aiComp.combat).toBe('mago');
	});

	test('un actor nuevo | tiene el estado flee, que es un huir', () => {
		expect(EntidadFactory.crearEntidad('goblin').aiComp.estados.flee).toBeInstanceOf(HuirAI);
		expect(EntidadFactory.crearEntidad('esqueleto').aiComp.estados.flee).toBeInstanceOf(HuirAI);
	});

});
