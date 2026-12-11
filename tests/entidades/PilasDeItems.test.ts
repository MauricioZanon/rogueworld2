import { soloConPan } from '../inventarioDePrueba';
import { accionesPosibles, ejecutarAccion } from '../../src/entidades/acciones/accionesPosibles';
import Acciones from '../../src/entidades/acciones/Acciones';
import Actor from '../../src/entidades/Actor';
import EntidadFactory from '../../src/entidades/EntidadFactory';
import {
	agregarAlInventario, cantidadQuePuedeCargar, pesoCargado, puedeCargar, quitarDelInventario
} from '../../src/entidades/inventario';
import Item from '../../src/entidades/Item';
import { deserializar, serializar } from '../../src/entidades/serializacion';
import { Stats } from '../../src/entidades/stats/stats';
import Mapa from '../../src/mapa/Mapa';
import { obtenerLocal } from '../../src/mapa/Posicion';
import Tile from '../../src/mapa/Tile';
import { EventManager } from '../../src/utils/event-manager/eventManager';
import { Eventos } from '../../src/utils/eventos/Eventos';
import { calcularFOV } from '../../src/utils/FOV/FOV';
import RNG from '../../src/utils/RNG/RNG';
import { IdEntidad } from '../../src/types/types';

/** En `z = 1` todo es pared salvo lo que se excava. */
function tile(x: number, y: number): Tile {
	return Mapa.obtenerTile(obtenerLocal({ x, y, z: 1 }));
}

function crearEn(id: 'goblin' | 'jugador', x: number, y: number): Actor {
	const actor = EntidadFactory.crearEntidad(id);
	if (id === 'jugador') soloConPan(actor);
	tile(x, y).actor = actor;
	return actor;
}

function pila(id: string, cantidad: number): Item {
	return EntidadFactory.crearItem(id as IdEntidad, cantidad);
}

/** Llena el inventario con escudos hasta que no entre otro. */
function llenarConEscudos(actor: Actor): void {
	while (puedeCargar(actor, EntidadFactory.crearItem('escudo_madera'))) {
		actor.inventarioComp.items.push(EntidadFactory.crearItem('escudo_madera'));
	}
}

beforeEach(() => {
	RNG.setSemilla('pilas');
	Mapa.reiniciar();
	EventManager.reiniciar();
	Eventos.reiniciar();
	for (let x = 0; x <= 6; x++) {
		for (let y = 0; y <= 6; y++) {
			tile(x, y).terreno = EntidadFactory.obtenerDefinicion('piso_tierra');
			tile(x, y).actor = null;
		}
	}
});

describe('el estado de una pila (PILE-1 a PILE-5)', () => {

	test('crearItem con cantidad | la pila tiene esa cantidad y pesa por todas', () => {
		const flechas = pila('flecha', 20);

		expect(flechas.cantidad).toBe(20);
		expect(flechas.apilable).toBe(true);
		expect(flechas.peso).toBeCloseTo(20 * flechas.pesoUnitario);
	});

	test('sin cantidad | 1', () => {
		expect(EntidadFactory.crearItem('daga_oxidada').cantidad).toBe(1);
	});

	test.each([
		['daga_oxidada', 2],
		['flecha', 0],
		['flecha', 1.5],
		['flecha', -3],
	])('crearItem(%s, %s) | error', (id, cantidad) => {
		expect(() => pila(id, cantidad)).toThrow(/cantidad/);
	});

	test('nombreConCantidad | el nombre para 1, la cantidad y el plural para más', () => {
		const flechas = pila('flecha', 20);

		expect(pila('flecha', 1).nombreConCantidad()).toBe('arrow');
		expect(flechas.nombreConCantidad()).toBe('20 arrows');
		expect(flechas.nombreConCantidad(3)).toBe('3 arrows');
		expect(flechas.nombreConCantidad(1)).toBe('arrow');
	});

	test('sin plural en los datos | usa el nombre', () => {
		expect(EntidadFactory.crearItem('pan').nombreConCantidad(2)).toBe('2 bread');
	});

	test('apilaCon | solo dos instancias distintas, apilables, de la misma definición', () => {
		const flechas = pila('flecha', 2);

		expect(flechas.apilaCon(pila('flecha', 3))).toBe(true);
		expect(flechas.apilaCon(flechas)).toBe(false);
		expect(flechas.apilaCon(pila('moneda', 3))).toBe(false);
		expect(EntidadFactory.crearItem('daga_oxidada').apilaCon(EntidadFactory.crearItem('daga_oxidada'))).toBe(false);
	});

	test('juntar | suma la cantidad y conserva el id', () => {
		const flechas = pila('flecha', 2);
		const id = flechas.idInstancia;

		flechas.juntar(pila('flecha', 3));

		expect(flechas.cantidad).toBe(5);
		expect(flechas.idInstancia).toBe(id);
	});

	test('separar una parte | un item nuevo, con otro id, y el resto queda en la pila', () => {
		const flechas = pila('flecha', 10);

		const parte = flechas.separar(4);

		expect(parte).not.toBe(flechas);
		expect(parte.id).toBe('flecha');
		expect(parte.idInstancia).not.toBe(flechas.idInstancia);
		expect(parte.cantidad).toBe(4);
		expect(flechas.cantidad).toBe(6);
	});

	test('separar todas | el mismo item', () => {
		const flechas = pila('flecha', 10);

		expect(flechas.separar(10)).toBe(flechas);
		expect(flechas.cantidad).toBe(10);
	});

	test.each([0, 11, 2.5])('separar %s de 10 | error y no cambia nada', (cantidad) => {
		const flechas = pila('flecha', 10);

		expect(() => flechas.separar(cantidad)).toThrow(/cantidad/);
		expect(flechas.cantidad).toBe(10);
	});

});

describe('pilas en un tile (PILE-6)', () => {

	test('flechas sobre un tile con flechas debajo de una daga | se juntan con la pila que estaba, que pasa arriba', () => {
		const t = tile(2, 2);
		const flechas = pila('flecha', 10);
		const daga = EntidadFactory.crearItem('daga_oxidada');
		t.agregarItem(flechas);
		t.agregarItem(daga);

		const resultado = t.agregarItem(pila('flecha', 5));

		expect(resultado).toBe(flechas);
		expect(t.items).toEqual([daga, flechas]);
		expect(flechas.cantidad).toBe(15);
		expect(t.itemDeArriba).toBe(flechas);
	});

	test('dos dagas | no se apilan', () => {
		const t = tile(2, 2);
		t.agregarItem(EntidadFactory.crearItem('daga_oxidada'));
		t.agregarItem(EntidadFactory.crearItem('daga_oxidada'));

		expect(t.items).toHaveLength(2);
	});

	test('quitar una parte | devuelve un item nuevo y deja el resto; registra el tile como modificado', () => {
		const t = tile(2, 2);
		const flechas = pila('flecha', 10);
		t.agregarItem(flechas);
		Tile.tomarCambios();

		const parte = t.quitarItem(flechas, 4);

		expect(parte.cantidad).toBe(4);
		expect(parte.idInstancia).not.toBe(flechas.idInstancia);
		expect(t.items).toEqual([flechas]);
		expect(flechas.cantidad).toBe(6);
		expect(Tile.tomarCambios().tiles.has(t)).toBe(true);
	});

	test('quitar toda la pila | la saca', () => {
		const t = tile(2, 2);
		const flechas = pila('flecha', 10);
		t.agregarItem(flechas);

		expect(t.quitarItem(flechas)).toBe(flechas);
		expect(t.items).toEqual([]);
	});

	test.each([0, 11])('quitar %s de 10 | null y no cambia nada', (cantidad) => {
		const t = tile(2, 2);
		const flechas = pila('flecha', 10);
		t.agregarItem(flechas);

		expect(t.quitarItem(flechas, cantidad)).toBeNull();
		expect(flechas.cantidad).toBe(10);
		expect(t.items).toEqual([flechas]);
	});

	test('quitar un item que no está | null', () => {
		expect(tile(2, 2).quitarItem(pila('flecha', 2))).toBeNull();
	});

});

describe('pilas en el inventario (PILE-7, PILE-8)', () => {

	test('monedas a un inventario con una pila de monedas en el segundo lugar | la pila crece y sigue segunda', () => {
		const jugador = crearEn('jugador', 1, 1);
		const monedas = pila('moneda', 2);
		jugador.inventarioComp.items.push(monedas, EntidadFactory.crearItem('daga_oxidada'));

		const resultado = agregarAlInventario(jugador, pila('moneda', 5));

		expect(resultado).toBe(monedas);
		expect(monedas.cantidad).toBe(7);
		expect(jugador.inventarioComp.items.map((i) => i.id)).toEqual(['pan', 'moneda', 'daga_oxidada']);
	});

	test('quitarDelInventario una parte | devuelve la parte y deja el resto en su lugar', () => {
		const jugador = crearEn('jugador', 1, 1);
		const monedas = pila('moneda', 5);
		jugador.inventarioComp.items.push(monedas);

		const parte = quitarDelInventario(jugador, monedas, 2);

		expect(parte.cantidad).toBe(2);
		expect(monedas.cantidad).toBe(3);
		expect(jugador.inventarioComp.items[1]).toBe(monedas);
		expect(quitarDelInventario(jugador, monedas, 4)).toBeNull();
		expect(quitarDelInventario(jugador, monedas)).toBe(monedas);
		expect(jugador.inventarioComp.items).not.toContain(monedas);
	});

	test('un goblin | empieza con una pila de 3 monedas (y la daga puesta)', () => {
		const goblin = EntidadFactory.crearEntidad('goblin');

		expect(goblin.inventarioComp.items.map((i) => [i.id, i.cantidad])).toEqual([['moneda', 3]]);
	});

	test('muere un goblin con 3 monedas sobre un tile con 2 monedas | el tile tiene una pila de 5', () => {
		const goblin = crearEn('goblin', 3, 3);
		tile(3, 3).agregarItem(pila('moneda', 2));

		Acciones.morir(goblin);

		const monedas = tile(3, 3).items.filter((i) => i.id === 'moneda');
		expect(monedas).toHaveLength(1);
		expect(monedas[0].cantidad).toBe(5);
	});

});

describe('serialización de las pilas (PILE-9)', () => {

	test('serializar y deserializar | conserva la cantidad; un item de 1 no la guarda', () => {
		const jugador = crearEn('jugador', 1, 1);
		jugador.inventarioComp.items.push(pila('flecha', 12));

		const datos = JSON.parse(JSON.stringify(serializar(jugador)));
		const copia = deserializar(datos);

		expect(datos.inventario[0]).not.toHaveProperty('cantidad');
		expect(datos.inventario[1].cantidad).toBe(12);
		expect(copia.inventarioComp.items.map((i) => [i.id, i.cantidad])).toEqual([['pan', 1], ['flecha', 12]]);
	});

	test('un item no apilable con cantidad 2 | error que nombra el item', () => {
		const datos = serializar(crearEn('jugador', 1, 1));
		datos.inventario = [{ definicion: 'daga_oxidada', idInstancia: 9, cantidad: 2 }];

		expect(() => deserializar(datos)).toThrow(/daga_oxidada/);
	});

});

describe('recoger y soltar cantidades (PILA-1 a PILA-4)', () => {

	test('recoger 4 de 10 flechas | lleva 4 (otro item), quedan 6 y consume el turno', () => {
		const jugador = crearEn('jugador', 2, 2);
		const flechas = pila('flecha', 10);
		tile(2, 2).agregarItem(flechas);

		expect(Acciones.recoger(jugador, flechas, 4)).toBe(true);

		const llevadas = jugador.inventarioComp.items.find((i) => i.id === 'flecha');
		expect(llevadas.cantidad).toBe(4);
		expect(llevadas).not.toBe(flechas);
		expect(tile(2, 2).items).toEqual([flechas]);
		expect(flechas.cantidad).toBe(6);
	});

	test('recoger flechas llevando flechas | la pila del inventario crece', () => {
		const jugador = crearEn('jugador', 2, 2);
		const llevadas = pila('flecha', 3);
		jugador.inventarioComp.items.push(llevadas);
		const flechas = pila('flecha', 10);
		tile(2, 2).agregarItem(flechas);

		Acciones.recoger(jugador, flechas);

		expect(jugador.inventarioComp.items.filter((i) => i.id === 'flecha')).toEqual([llevadas]);
		expect(llevadas.cantidad).toBe(13);
		expect(tile(2, 2).items).toEqual([]);
	});

	test.each([0, 11, 2.5])('recoger %s de 10 | false y nada cambia', (cantidad) => {
		const jugador = crearEn('jugador', 2, 2);
		const flechas = pila('flecha', 10);
		tile(2, 2).agregarItem(flechas);

		expect(Acciones.recoger(jugador, flechas, cantidad)).toBe(false);
		expect(flechas.cantidad).toBe(10);
		expect(jugador.inventarioComp.items.map((i) => i.id)).toEqual(['pan']);
	});

	test('una pila que no entra entera | no la recoge; cantidadQuePuedeCargar dice cuántas entran, y esas sí', () => {
		const jugador = crearEn('jugador', 2, 2);
		llenarConEscudos(jugador);
		const piedras = pila('piedra', 100);
		tile(2, 2).agregarItem(piedras);
		const libre = Stats.valor(jugador, 'pesoMaximo') - pesoCargado(jugador);
		const entran = Math.floor((libre / piedras.pesoUnitario) + 1e-9);

		expect(entran).toBeGreaterThan(0);
		expect(cantidadQuePuedeCargar(jugador, piedras)).toBe(entran);
		expect(Acciones.recoger(jugador, piedras)).toBe(false);
		expect(Acciones.recoger(jugador, piedras, entran)).toBe(true);
		expect(piedras.cantidad).toBe(100 - entran);
	});

	test('cantidadQuePuedeCargar | todas si entran; 0 sin inventario', () => {
		const jugador = crearEn('jugador', 2, 2);

		expect(cantidadQuePuedeCargar(jugador, pila('flecha', 10))).toBe(10);
		expect(cantidadQuePuedeCargar(EntidadFactory.crearEntidad('zombi'), pila('flecha', 10))).toBe(0);
	});

	test('soltar 3 de 5 monedas sobre un tile con 2 | lleva 2, el tile tiene una pila de 5 arriba', () => {
		const jugador = crearEn('jugador', 2, 2);
		const llevadas = pila('moneda', 5);
		jugador.inventarioComp.items.push(llevadas);
		const enElTile = pila('moneda', 2);
		tile(2, 2).agregarItem(enElTile);
		tile(2, 2).agregarItem(EntidadFactory.crearItem('hueso'));

		expect(Acciones.soltar(jugador, llevadas, 3)).toBe(true);

		expect(llevadas.cantidad).toBe(2);
		expect(tile(2, 2).itemDeArriba).toBe(enElTile);
		expect(enElTile.cantidad).toBe(5);
	});

	test('soltar más de las que lleva | false', () => {
		const jugador = crearEn('jugador', 2, 2);
		const llevadas = pila('moneda', 5);
		jugador.inventarioComp.items.push(llevadas);

		expect(Acciones.soltar(jugador, llevadas, 6)).toBe(false);
		expect(llevadas.cantidad).toBe(5);
		expect(tile(2, 2).items).toEqual([]);
	});

	test('los eventos | dicen la cantidad movida y la pila en que quedó', () => {
		const jugador = crearEn('jugador', 2, 2);
		const llevadas = pila('flecha', 3);
		jugador.inventarioComp.items.push(llevadas);
		const flechas = pila('flecha', 10);
		tile(2, 2).agregarItem(flechas);
		const eventos: [string, Item, number][] = [];
		Eventos.suscribir('recoger', ({ item, cantidad }) => eventos.push(['recoger', item, cantidad]));
		Eventos.suscribir('soltar', ({ item, cantidad }) => eventos.push(['soltar', item, cantidad]));

		Acciones.recoger(jugador, flechas, 4);
		Acciones.soltar(jugador, llevadas, 2);

		expect(eventos).toEqual([['recoger', llevadas, 4], ['soltar', flechas, 2]]);
	});

});

describe('recoger pilas en accionesPosibles (PILA-5)', () => {

	let jugador: Actor;

	beforeEach(() => {
		jugador = crearEn('jugador', 2, 2);
		calcularFOV(jugador);
	});

	function recoger(): { texto: string; motivo?: string } {
		return accionesPosibles(jugador, tile(2, 2)).find((accion) => accion.id === 'recoger');
	}

	test('una pila que entra entera | "Recoger 10 arrows"', () => {
		tile(2, 2).agregarItem(pila('flecha', 10));

		expect(recoger()).toEqual({ id: 'recoger', texto: 'Pick up 10 arrows', motivo: undefined });
	});

	test('una pila que entra en parte | lo dice, y ejecutarla recoge lo que entra', () => {
		llenarConEscudos(jugador);
		const piedras = pila('piedra', 100);
		tile(2, 2).agregarItem(piedras);
		const entran = cantidadQuePuedeCargar(jugador, piedras);

		expect(recoger().texto).toBe(`Pick up ${ entran } stones (you can't carry more)`);
		expect(recoger().motivo).toBeUndefined();
		expect(ejecutarAccion(jugador, tile(2, 2), 'recoger')).toBe(true);
		expect(piedras.cantidad).toBe(100 - entran);
	});

	test('una pila de la que no entra ninguna | bloqueada con el motivo de siempre', () => {
		llenarConEscudos(jugador);
		while (cantidadQuePuedeCargar(jugador, pila('piedra', 1)) > 0) {
			agregarAlInventario(jugador, pila('piedra', 1));
		}
		tile(2, 2).agregarItem(pila('piedra', 5));

		expect(recoger().motivo).toMatch(/^You can't carry stone: [\d.]+\/30 kg\.$/);
	});

});
