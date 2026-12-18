import Actor from '../../../src/entidades/Actor';
import EntidadFactory from '../../../src/entidades/EntidadFactory';
import { Mana } from '../../../src/entidades/magia/mana';
import { regenerar } from '../../../src/entidades/regeneracion';
import { deserializar, serializar } from '../../../src/entidades/serializacion';
import { Stats } from '../../../src/entidades/stats/stats';
import Mapa from '../../../src/mapa/Mapa';
import { EventManager } from '../../../src/utils/event-manager/eventManager';

/** El maná (spec `specs/archivo/34-mana-y-hechizos.md`, punto 1). */

const MINUTO = 60_000;

function conAtributo(actor: Actor, stat: 'INT' | 'WIS', valor: number): void {
	Stats.agregarModificador(actor, { fuente: `test:${ stat }`, nombre: 'test', stat, tipo: 'suma', valor: valor - Stats.valor(actor, stat) });
}

let jugador: Actor;

beforeEach(() => {
	Mapa.reiniciar();
	EventManager.reiniciar();
	jugador = EntidadFactory.crearEntidad('player');
	conAtributo(jugador, 'INT', 12);
	conAtributo(jugador, 'WIS', 10);
});

describe('los stats del maná (MAN-1)', () => {

	test('con INT 12 y WIS 10 | 22 de máximo, 2 por minuto y 80 % para lanzar', () => {
		expect(Stats.valor(jugador, 'manaMaximo')).toBe(22);
		expect(Stats.valor(jugador, 'regeneracionDeMana')).toBe(2);
		expect(Stats.valor(jugador, 'lanzarHechizos')).toBe(80);
	});

	test('con +2 a WIS | 24 de máximo y la misma regeneración; con WIS 15, 3 por minuto', () => {
		Stats.agregarModificador(jugador, { fuente: 'test', nombre: 'test', stat: 'WIS', tipo: 'suma', valor: 2 });

		expect(Stats.valor(jugador, 'manaMaximo')).toBe(24);
		expect(Stats.valor(jugador, 'regeneracionDeMana')).toBe(2);

		conAtributo(jugador, 'WIS', 15);

		expect(Stats.valor(jugador, 'regeneracionDeMana')).toBe(3);
	});

});

describe('el maná actual (MAN-2, MAN-3)', () => {

	test('un actor nuevo | lleno', () => {
		expect(Mana.actual(jugador)).toBe(22);
		expect(Mana.maximo(jugador)).toBe(22);
	});

	test('gastar 5 | 17; no baja de 0', () => {
		Mana.gastar(jugador, 5);

		expect(Mana.actual(jugador)).toBe(17);

		Mana.gastar(jugador, 40);

		expect(Mana.actual(jugador)).toBe(0);
	});

	test('un minuto de juego | recupera 2, aunque la vida esté llena; no pasa del máximo', () => {
		Mana.gastar(jugador, 5);

		regenerar(jugador, MINUTO);

		expect(Mana.actual(jugador)).toBe(19);

		regenerar(jugador, 10 * MINUTO);

		expect(Mana.actual(jugador)).toBe(22);
		expect(jugador.mana).toBeUndefined();
	});

	test('si un modificador baja el máximo por debajo del actual | el actual es el máximo', () => {
		Mana.gastar(jugador, 1);
		Stats.agregarModificador(jugador, { fuente: 'test', nombre: 'test', stat: 'INT', tipo: 'suma', valor: -6 });

		expect(Mana.actual(jugador)).toBe(16);
	});

	test('llenar | vuelve al máximo', () => {
		Mana.gastar(jugador, 10);

		Mana.llenar(jugador);

		expect(Mana.actual(jugador)).toBe(22);
	});

});

describe('guardar y cargar (MAN-4)', () => {

	test('conserva el maná gastado', () => {
		Mana.gastar(jugador, 7);

		const datos = serializar(jugador);

		expect(datos.mana).toBe(15);
		expect(Mana.actual(deserializar(JSON.parse(JSON.stringify(datos))))).toBe(15);
	});

	test('lleno | no guarda el campo, y sin él está lleno', () => {
		const datos = serializar(jugador);

		expect(datos).not.toHaveProperty('mana');
		expect(Mana.actual(deserializar(datos))).toBe(Mana.maximo(deserializar(datos)));
	});

});
