import Actor from '../../src/entidades/Actor';
import EntidadFactory from '../../src/entidades/EntidadFactory';
import { Modificador, Stats } from '../../src/entidades/stats/stats';
import { EventManager } from '../../src/utils/event-manager/eventManager';
import RNG from '../../src/utils/RNG/RNG';
import { NOMBRES_DE_STATS, describirStat, marcaDeCambio, statsParaElSidebar } from '../../src/vistas/gamescreen/utils/describirStat';

const FUERZA_DE_GIGANTE: Modificador = { fuente: 'efecto:gigante', nombre: 'giant strength', stat: 'STR', tipo: 'suma', valor: 2 };
const BENDECIDO: Modificador = { fuente: 'efecto:bendecido', nombre: 'bendecido', stat: 'STR', tipo: 'multiplicador', valor: 1.5 };
const MALDICION: Modificador = { fuente: 'efecto:maldicion', nombre: 'maldición', stat: 'STR', tipo: 'suma', valor: -20 };

let jugador: Actor;

beforeEach(() => {
	RNG.setSemilla('describirStat');
	EventManager.reiniciar();
	jugador = EntidadFactory.crearEntidad('jugador');
});

describe('Stats.explicar (EXP-1)', () => {

	test('sin modificadores | el valor y una sola parte, la base', () => {
		expect(Stats.explicar(jugador, 'STR')).toEqual({
			stat: 'STR',
			valor: 10,
			base: 10,
			partes: [{ tipo: 'base', valor: 10, descripcion: 'base 10' }],
		});
	});

	test('+2 y ×1.5 | la base y los dos modificadores, en el orden en que se agregaron', () => {
		Stats.agregarModificador(jugador, FUERZA_DE_GIGANTE);
		Stats.agregarModificador(jugador, BENDECIDO);

		const explicacion = Stats.explicar(jugador, 'STR');

		expect(explicacion.valor).toBe(18);
		expect(explicacion.base).toBe(10);
		expect(explicacion.partes.map((parte) => parte.tipo)).toEqual(['base', 'suma', 'multiplicador']);
	});

	test('por debajo del mínimo | lo dice en la última parte', () => {
		Stats.agregarModificador(jugador, MALDICION);

		const { partes } = Stats.explicar(jugador, 'STR');

		expect(partes[partes.length - 1]).toEqual({ tipo: 'minimo', valor: 0 });
	});

});

describe('describirStat (EXP-2)', () => {

	test('+2 y ×1.5 de STR | Strength 18: base 10, +2 (giant strength), ×1.5 (bendecido)', () => {
		Stats.agregarModificador(jugador, FUERZA_DE_GIGANTE);
		Stats.agregarModificador(jugador, BENDECIDO);

		expect(describirStat(jugador, 'STR')).toBe('Strength 18: base 10, +2 (giant strength), ×1.5 (bendecido)');
	});

	test('la vida máxima | Vida máxima 50: 5 × CON 10', () => {
		expect(describirStat(jugador, 'saludMaxima')).toBe('Max health 50: 5 × CON 10');
	});

	test('-20 de STR | Strength 0: base 10, -20 (maldición), no lower than 0', () => {
		Stats.agregarModificador(jugador, MALDICION);

		expect(describirStat(jugador, 'STR')).toBe('Strength 0: base 10, -20 (maldición), no lower than 0');
	});

	test('todos los stats tienen nombre', () => {
		['STR', 'DEX', 'INT', 'CUN', 'WIS', 'CON', 'saludMaxima', 'pesoMaximo', 'velocidad', 'rangoVision'].forEach((stat) => {
			expect(NOMBRES_DE_STATS[stat as keyof typeof NOMBRES_DE_STATS]).toMatch(/\S/);
		});
	});

});

describe('stats para el sidebar (EXP-3, EXP-4)', () => {

	test('los seis atributos, en orden, con valor, base y explicación', () => {
		const stats = statsParaElSidebar(jugador);

		expect(stats.map((stat) => stat.stat)).toEqual(['STR', 'DEX', 'INT', 'CUN', 'WIS', 'CON']);
		expect(stats[0]).toEqual({ stat: 'STR', valor: 10, base: 10, explicacion: 'Strength 10: base 10' });
	});

	test('la marca | ▲ si el efectivo es mayor que la base, ▼ si es menor, nada si es igual', () => {
		expect(marcaDeCambio({ valor: 12, base: 10 })).toBe('▲');
		expect(marcaDeCambio({ valor: 8, base: 10 })).toBe('▼');
		expect(marcaDeCambio({ valor: 10, base: 10 })).toBe('');
	});

});
