import { soloConPan } from '../inventarioDePrueba';
import Acciones from '../../src/entidades/acciones/Acciones';
import Actor from '../../src/entidades/Actor';
import Entidad from '../../src/entidades/Entidad';
import EntidadFactory from '../../src/entidades/EntidadFactory';
import { pesoCargado, puedeCargar } from '../../src/entidades/inventario';
import Item from '../../src/entidades/Item';
import { deserializar, serializar } from '../../src/entidades/serializacion';
import Mapa from '../../src/mapa/Mapa';
import { obtenerLocal } from '../../src/mapa/Posicion';
import Tile from '../../src/mapa/Tile';
import { EventManager } from '../../src/utils/event-manager/eventManager';
import { Eventos } from '../../src/utils/eventos/Eventos';
import { calcularFOV } from '../../src/utils/FOV/FOV';
import RNG from '../../src/utils/RNG/RNG';
import { Stats } from '../../src/entidades/stats/stats';
import { itemEn } from '../../src/entidades/equipo';
import { conTodoIluminado } from '../luzDePrueba';

conTodoIluminado();

/** En `z = 1` todo es pared salvo lo que se excava. */
function tile(x: number, y: number): Tile {
	return Mapa.obtenerTile(obtenerLocal({ x, y, z: 1 }));
}

function excavarArea(x0: number, y0: number, x1: number, y1: number): void {
	for (let x = x0; x <= x1; x++) {
		for (let y = y0; y <= y1; y++) {
			tile(x, y).terreno = EntidadFactory.obtenerDefinicion('piso_tierra');
			tile(x, y).actor = null;
		}
	}
}

function crearEn(id: 'goblin' | 'zombi' | 'jugador', x: number, y: number): Actor {
	const actor = EntidadFactory.crearEntidad(id);
	if (id === 'jugador') soloConPan(actor);
	tile(x, y).actor = actor;
	return actor;
}

beforeEach(() => {
	RNG.setSemilla('items');
	Mapa.reiniciar();
	EventManager.reiniciar();
	Eventos.reiniciar();
	excavarArea(0, 0, 8, 6);
});

describe('instancias de items (ITEM-1, ITEM-2)', () => {

	test('crearItem | instancias distintas, con ids distintos, que leen los datos de la definición', () => {
		const una = EntidadFactory.crearItem('daga_oxidada');
		const otra = EntidadFactory.crearItem('daga_oxidada');

		expect(una).toBeInstanceOf(Item);
		expect(una).not.toBe(otra);
		expect(una.idInstancia).not.toBe(otra.idInstancia);
		expect(una.id).toBe('daga_oxidada');
		expect(una.renderComp).toBe(EntidadFactory.obtenerDefinicion('daga_oxidada').renderComp);
		expect(una.peso).toBeGreaterThan(0);
	});

	test('crearEntidad con un item | error que remite a crearItem', () => {
		expect(() => EntidadFactory.crearEntidad('daga_oxidada')).toThrow(/crearItem/);
	});

	test('crearItem con un actor o un terreno | error', () => {
		expect(() => EntidadFactory.crearItem('goblin')).toThrow(/no es un item/);
		expect(() => EntidadFactory.crearItem('piso_tierra')).toThrow(/no es un item/);
	});

	test('los items no se pueden modificar', () => {
		const daga = EntidadFactory.crearItem('daga_oxidada');

		expect(() => {
			(daga.renderComp as { simbolo: string }).simbolo = 'X';
		}).toThrow(TypeError);
	});

});

describe('items en un tile (ITEM-3)', () => {

	test('un item en el tile | se ve su símbolo; con un actor encima, el del actor; sin el item, el de la feature', () => {
		const t = tile(2, 2);
		t.feature = EntidadFactory.obtenerDefinicion('tumba');
		const daga = EntidadFactory.crearItem('daga_oxidada');

		t.agregarItem(daga);
		expect(t.simbolo).toBe(daga.renderComp.simbolo);

		t.actor = EntidadFactory.crearEntidad('goblin');
		expect(t.simbolo).toBe('g');

		t.actor = null;
		t.quitarItem(daga);
		expect(t.simbolo).toBe('†');
	});

	test('varios items | se ve el último que se agregó (el de arriba)', () => {
		const t = tile(2, 2);
		t.agregarItem(EntidadFactory.crearItem('daga_oxidada'));
		const pan = EntidadFactory.crearItem('pan');

		t.agregarItem(pan);

		expect(t.items).toHaveLength(2);
		expect(t.itemDeArriba).toBe(pan);
		expect(t.simbolo).toBe(pan.renderComp.simbolo);
	});

	test('agregar o quitar un item | registra el tile como modificado', () => {
		const t = tile(2, 2);
		Tile.tomarCambios();

		t.agregarItem(EntidadFactory.crearItem('pan'));

		expect(Tile.tomarCambios().tiles.has(t)).toBe(true);
	});

	test('la memoria del jugador | recuerda el item de arriba', () => {
		const jugador = crearEn('jugador', 1, 1);
		const pan = EntidadFactory.crearItem('pan');
		tile(3, 3).agregarItem(pan);

		calcularFOV(jugador);

		expect(jugador.visionComp.memoria.get(tile(3, 3))).toBe(pan.renderComp.simbolo);
	});

});

describe('inventario (ITEM-4)', () => {

	test('el jugador empieza con pan, dos antorchas, un yesquero y vendas; un goblin, con monedas (y la daga puesta); un esqueleto, con un hueso; un zombi no tiene inventario', () => {
		expect(EntidadFactory.crearEntidad('jugador').inventarioComp.items.map((item) => item.id)).toEqual(['pan', 'antorcha', 'antorcha', 'yesquero', 'venda']);
		expect(EntidadFactory.crearEntidad('goblin').inventarioComp.items.map((item) => item.id)).toEqual(['moneda']);
		expect(EntidadFactory.crearEntidad('esqueleto').inventarioComp.items.map((item) => item.id)).toEqual(['hueso']);
		expect(EntidadFactory.crearEntidad('zombi').inventarioComp).toBeUndefined();
	});

	test('dos goblins | cada uno con su propia daga', () => {
		const uno = EntidadFactory.crearEntidad('goblin');
		const otro = EntidadFactory.crearEntidad('goblin');

		expect(itemEn(uno, 'manoPrincipal')).not.toBe(itemEn(otro, 'manoPrincipal'));
		expect(uno.inventarioComp.items).not.toBe(otro.inventarioComp.items);
	});

	test('el peso máximo es un stat derivado: no está en el inventario', () => {
		const jugador = EntidadFactory.crearEntidad('jugador');

		expect(Stats.valor(jugador, 'pesoMaximo')).toBeGreaterThan(0);
		expect(jugador.inventarioComp).not.toHaveProperty('pesoMaximo');
	});

	test('pesoCargado | la suma de los pesos de los items', () => {
		const jugador = EntidadFactory.crearEntidad('jugador');
		const suma = jugador.inventarioComp.items.reduce((total, item) => total + item.peso, 0);

		expect(pesoCargado(jugador)).toBeCloseTo(suma);
		expect(pesoCargado(soloConPan(jugador))).toBeCloseTo(jugador.inventarioComp.items[0].peso);
	});

});

describe('recoger y soltar (ITEM-5)', () => {

	test('el jugador recoge un item de su tile | pasa a su inventario, el tile queda vacío y consume el turno', () => {
		const jugador = crearEn('jugador', 2, 2);
		const daga = EntidadFactory.crearItem('daga_oxidada');
		tile(2, 2).agregarItem(daga);

		expect(Acciones.recoger(jugador, daga)).toBe(true);

		expect(jugador.inventarioComp.items).toContain(daga);
		expect(tile(2, 2).items).toEqual([]);
	});

	test('un item de otro tile | no lo recoge', () => {
		const jugador = crearEn('jugador', 2, 2);
		const daga = EntidadFactory.crearItem('daga_oxidada');
		tile(3, 2).agregarItem(daga);

		expect(Acciones.recoger(jugador, daga)).toBe(false);

		expect(tile(3, 2).items).toEqual([daga]);
	});

	test('más pesado que lo que le queda | no lo recoge y no consume el turno', () => {
		const jugador = crearEn('jugador', 2, 2);
		const escudos: Item[] = [];
		while (puedeCargar(jugador, EntidadFactory.crearItem('escudo_madera'))) {
			const escudo = EntidadFactory.crearItem('escudo_madera');
			jugador.inventarioComp.items.push(escudo);
			escudos.push(escudo);
		}
		const otro = EntidadFactory.crearItem('escudo_madera');
		tile(2, 2).agregarItem(otro);

		expect(Acciones.recoger(jugador, otro)).toBe(false);

		expect(tile(2, 2).items).toEqual([otro]);
		expect(pesoCargado(jugador)).toBeLessThanOrEqual(Stats.valor(jugador, 'pesoMaximo'));
	});

	test('un actor sin inventario | no recoge nada', () => {
		const zombi = crearEn('zombi', 2, 2);
		const daga = EntidadFactory.crearItem('daga_oxidada');
		tile(2, 2).agregarItem(daga);

		expect(Acciones.recoger(zombi, daga)).toBe(false);
	});

	test('soltar un item del inventario | queda arriba de la pila del tile y consume el turno', () => {
		const jugador = crearEn('jugador', 2, 2);
		tile(2, 2).agregarItem(EntidadFactory.crearItem('hueso'));
		const pan = jugador.inventarioComp.items[0];

		expect(Acciones.soltar(jugador, pan)).toBe(true);

		expect(jugador.inventarioComp.items).toEqual([]);
		expect(tile(2, 2).itemDeArriba).toBe(pan);
	});

	test('soltar un item que no lleva | no consume el turno', () => {
		const jugador = crearEn('jugador', 2, 2);

		expect(Acciones.soltar(jugador, EntidadFactory.crearItem('pan'))).toBe(false);
		expect(tile(2, 2).items).toEqual([]);
	});

	test('recoger y soltar | avisan por Eventos', () => {
		const jugador = crearEn('jugador', 2, 2);
		const daga = EntidadFactory.crearItem('daga_oxidada');
		tile(2, 2).agregarItem(daga);
		const eventos: string[] = [];
		Eventos.suscribir('recoger', ({ actor, item }) => eventos.push(`recoger ${ actor.id } ${ item.id }`));
		Eventos.suscribir('soltar', ({ actor, item }) => eventos.push(`soltar ${ actor.id } ${ item.id }`));

		Acciones.recoger(jugador, daga);
		Acciones.soltar(jugador, daga);

		expect(eventos).toEqual(['recoger jugador daga_oxidada', 'soltar jugador daga_oxidada']);
	});

});

describe('al morir (ITEM-6)', () => {

	test('muere un goblin | su daga y sus monedas quedan en el tile donde murió, encima de su cadáver', () => {
		const goblin = crearEn('goblin', 3, 3);
		const [monedas] = goblin.inventarioComp.items;
		const daga = itemEn(goblin, 'manoPrincipal');

		Acciones.morir(goblin);

		expect(tile(3, 3).actor).toBeNull();
		expect(tile(3, 3).items).toEqual(expect.arrayContaining([daga, monedas]));
		expect(tile(3, 3).items).toHaveLength(3);
		expect(tile(3, 3).items[0].id).toBe('cadaver_goblin');
		expect(goblin.inventarioComp.items).toEqual([]);
	});

});

describe('puertas con items (ITEM-7)', () => {

	test('cerrar una puerta con un item | no la cierra y no consume el turno', () => {
		const jugador: Entidad = crearEn('jugador', 2, 2);
		const puerta = tile(3, 2);
		puerta.terreno = EntidadFactory.obtenerDefinicion('puerta_abierta');
		puerta.agregarItem(EntidadFactory.crearItem('pan'));

		expect(Acciones.cerrar(jugador, puerta)).toBe(false);

		expect(puerta.terreno.id).toBe('puerta_abierta');
	});

});

describe('serialización del inventario (ITEM-8)', () => {

	test('serializar y deserializar al jugador | conserva los items (definición e id)', () => {
		const jugador = crearEn('jugador', 2, 2);
		jugador.inventarioComp.items.push(EntidadFactory.crearItem('daga_oxidada'));

		const datos = JSON.parse(JSON.stringify(serializar(jugador)));
		const copia = deserializar(datos);

		expect(datos.inventario).toEqual(jugador.inventarioComp.items.map((item) => expect.objectContaining({ definicion: item.id, idInstancia: item.idInstancia })));
		expect(copia.inventarioComp.items.map((item) => [item.id, item.idInstancia]))
			.toEqual(jugador.inventarioComp.items.map((item) => [item.id, item.idInstancia]));
		expect(copia.inventarioComp.items[0]).toBeInstanceOf(Item);
	});

	test('deserializar | reserva los ids de los items', () => {
		const jugador = crearEn('jugador', 2, 2);
		const datos = serializar(jugador);
		datos.inventario = [{ definicion: 'pan', idInstancia: 5000 }];

		deserializar(datos);

		expect(EntidadFactory.crearItem('pan').idInstancia).toBeGreaterThan(5000);
	});

	test('un item que ya no existe | error que nombra el id', () => {
		const datos = serializar(crearEn('jugador', 2, 2));
		datos.inventario = [{ definicion: 'no_existe', idInstancia: 9 }];

		expect(() => deserializar(datos)).toThrow(/no_existe/);
	});

});
