import Acciones from '../../src/entidades/acciones/Acciones';
import { motivoParaNoUsar } from '../../src/entidades/acciones/Usar';
import Actor from '../../src/entidades/Actor';
import { Efectos } from '../../src/entidades/efectos/Efectos';
import EntidadFactory from '../../src/entidades/EntidadFactory';
import Item from '../../src/entidades/Item';
import { deserializar, serializar } from '../../src/entidades/serializacion';
import Mapa from '../../src/mapa/Mapa';
import { obtenerLocal } from '../../src/mapa/Posicion';
import Tile from '../../src/mapa/Tile';
import { IdEntidad } from '../../src/types/types';
import { EventManager } from '../../src/utils/event-manager/eventManager';
import { Eventos, EventosDeJuego } from '../../src/utils/eventos/Eventos';
import RNG from '../../src/utils/RNG/RNG';

/** La acción de usar un item (spec `specs/archivo/11-usar-items.md`, punto 2). */

/** En `z = 1` todo es pared salvo lo que se excava. */
function tile(x: number, y: number): Tile {
	return Mapa.obtenerTile(obtenerLocal({ x, y, z: 1 }));
}

/** Crea el item y lo pone en el inventario del jugador. */
function darle(id: string, cantidad = 1): Item {
	const item = EntidadFactory.crearItem(id as IdEntidad, cantidad);
	jugador.inventarioComp.items.push(item);
	return item;
}

function idsDelInventario(): string[] {
	return jugador.inventarioComp.items.map((item) => item.id);
}

let jugador: Actor;
let usos: EventosDeJuego['usar'][];

beforeEach(() => {
	RNG.setSemilla('usar');
	Mapa.reiniciar();
	EventManager.reiniciar();
	Eventos.reiniciar();
	tile(1, 1).terreno = EntidadFactory.obtenerDefinicion('dirt_floor');
	tile(1, 1).actor = null;
	jugador = EntidadFactory.crearEntidad('player');
	tile(1, 1).actor = jugador;
	jugador.inventarioComp.items = [];
	usos = [];
	Eventos.suscribir('usar', (datos) => usos.push(datos));
});

describe('la poción de curación (USOA-1, USOA-2)', () => {

	test('con 30 de 50 | cura hasta 50, la gasta y emite usar con curado 20', () => {
		jugador.statsComp.salud.actual = 30;
		const pocion = darle('healing_potion');

		expect(Acciones.usar(jugador, pocion)).toBe(true);

		expect(jugador.statsComp.salud.actual).toBe(50);
		expect(idsDelInventario()).toEqual([]);
		expect(usos).toHaveLength(1);
		expect(usos[0]).toMatchObject({ actor: jugador, item: pocion, verbo: 'beber', curado: 20 });
	});

	test('con 45 de 50 | no pasa de la máxima: curado 5', () => {
		jugador.statsComp.salud.actual = 45;

		Acciones.usar(jugador, darle('healing_potion'));

		expect(jugador.statsComp.salud.actual).toBe(50);
		expect(usos[0].curado).toBe(5);
	});

	test('con la vida llena | no se puede: lo explica, devuelve false y no la gasta', () => {
		const pocion = darle('healing_potion');

		expect(motivoParaNoUsar(jugador, pocion)).toBe('It wouldn\'t do anything: you\'re already at full health.');
		expect(Acciones.usar(jugador, pocion)).toBe(false);
		expect(jugador.inventarioComp.items).toEqual([pocion]);
		expect(usos).toEqual([]);
	});

	test('cuesta un turno normal', () => {
		jugador.statsComp.salud.actual = 30;

		Acciones.usar(jugador, darle('healing_potion'));

		expect(jugador.aiComp.multiplicadorDeCosto).toBe(1);
	});

});

describe('el antídoto (USOA-1, USOA-2)', () => {

	test('envenenado | le quita el veneno', () => {
		Efectos.aplicar(jugador, 'poisoned');

		expect(Acciones.usar(jugador, darle('antidote'))).toBe(true);

		expect(Efectos.tiene(jugador, 'poisoned')).toBe(false);
	});

	test('sin veneno | no te haría nada', () => {
		expect(motivoParaNoUsar(jugador, darle('antidote'))).toBe('It wouldn\'t do anything: you aren\'t poisoned, sick or stomach-sick.');
	});

});

describe('el pan y las bayas (USOA-2)', () => {

	test('el pan | aplica saciado, también con la vida llena', () => {
		const pan = darle('bread');

		expect(motivoParaNoUsar(jugador, pan)).toBeUndefined();
		expect(Acciones.usar(jugador, pan)).toBe(true);

		expect(Efectos.tiene(jugador, 'well_fed')).toBe(true);
		expect(usos[0]).toMatchObject({ item: pan, verbo: 'comer', curado: 0 });
	});

	test('una baya de una pila de 5 | quedan 4 en la misma pila', () => {
		jugador.statsComp.salud.actual = 30;
		const bayas = darle('berry', 5);

		Acciones.usar(jugador, bayas);

		expect(jugador.inventarioComp.items).toEqual([bayas]);
		expect(bayas.cantidad).toBe(4);
		expect(usos[0].item).not.toBe(bayas);
		expect(usos[0].item.cantidad).toBe(1);
		expect(jugador.statsComp.salud.actual).toBe(31);
	});

});

describe('lo que no se puede usar (USOA-1, USOA-2)', () => {

	test('un item que no lleva | No lo llevas, y no hace nada', () => {
		jugador.statsComp.salud.actual = 30;
		const pocion = EntidadFactory.crearItem('healing_potion' as IdEntidad);

		expect(motivoParaNoUsar(jugador, pocion)).toBe('You aren\'t carrying it.');
		expect(Acciones.usar(jugador, pocion)).toBe(false);
		expect(jugador.statsComp.salud.actual).toBe(30);
	});

	test('la daga | No se puede usar', () => {
		const daga = darle('rusty_dagger');

		expect(motivoParaNoUsar(jugador, daga)).toBe('It can\'t be used.');
		expect(Acciones.usar(jugador, daga)).toBe(false);
	});

});

describe('guardar y cargar (sin estado nuevo)', () => {

	test('conserva la poción del inventario y el tiempo que le queda a saciado', () => {
		Acciones.usar(jugador, darle('bread'));
		Efectos.avanzar(jugador, 30_000);
		darle('healing_potion');
		const restante = Efectos.activos(jugador)[0].restante;

		const cargado = deserializar(JSON.parse(JSON.stringify(serializar(jugador))));

		expect(cargado.inventarioComp.items.map((item) => item.id)).toEqual(['healing_potion']);
		expect(Efectos.activos(cargado)).toEqual([expect.objectContaining({ id: 'well_fed', restante })]);
		expect(restante).toBe(90_000);
	});

});
