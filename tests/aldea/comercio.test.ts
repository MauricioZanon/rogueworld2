import Acciones from '../../src/entidades/acciones/Acciones';
import Actor from '../../src/entidades/Actor';
import {
	mercanciasDe, monedasDe, motivoParaNoComerciar, motivoParaNoComprar, motivoParaNoVender, precioDeCompra, precioDeVenta, valorDe
} from '../../src/entidades/comercio';
import EntidadFactory from '../../src/entidades/EntidadFactory';
import { agregarAlInventario } from '../../src/entidades/inventario';
import Item from '../../src/entidades/Item';
import { cambiarReputacion } from '../../src/entidades/reputacion';
import { deserializar, serializar } from '../../src/entidades/serializacion';
import Mapa from '../../src/mapa/Mapa';
import { EventManager } from '../../src/utils/event-manager/eventManager';
import { Eventos } from '../../src/utils/eventos/Eventos';
import RNG from '../../src/utils/RNG/RNG';
import { Tiempo } from '../../src/utils/tiempo/Tiempo';
import { IdEntidad } from '../../src/types/types';
import { actorEn, excavarArea, local, tile } from '../entidades/AI-states/mapaDePrueba';
import { conTodoIluminado } from '../luzDePrueba';

conTodoIluminado();

/** El comercio (spec `specs/archivo/aldeas-npc-y-comercio.md`, punto 4). */

let jugador: Actor;
let mercader: Actor;

beforeEach(() => {
	RNG.setSemilla('comercio');
	Mapa.reiniciar();
	EventManager.reiniciar();
	Eventos.reiniciar();
	Tiempo.reiniciar();
	excavarArea(0, 0, 20, 10);
	jugador = actorEn('jugador', 5, 5);
	mercader = actorEn('mercader', 6, 5);
	EventManager.quitar(mercader);
	agregarAlInventario(mercader, EntidadFactory.crearItem('moneda', 100));
});

afterAll(() => Tiempo.reiniciar());

function darAlJugador(id: IdEntidad, cantidad = 1): Item {
	return agregarAlInventario(jugador, EntidadFactory.crearItem(id, cantidad));
}

function delMercader(id: string): Item {
	return mercanciasDe(mercader).find((item) => item.id === id);
}

describe('Precios (COMR-1)', () => {

	test('una espada corta de valor 40 | se compra a 60 y se vende a 16', () => {
		const espada = EntidadFactory.crearItem('espada_corta');

		expect(valorDe(espada)).toBe(40);
		expect(precioDeVenta(mercader, espada)).toBe(60);
		expect(precioDeCompra(mercader, espada)).toBe(16);
	});

	test('10 flechas de valor 1 | se compran a 20 y se venden a 10: el precio se redondea por unidad', () => {
		const flechas = EntidadFactory.crearItem('flecha', 10);

		expect(precioDeVenta(mercader, flechas)).toBe(20);
		expect(precioDeVenta(mercader, flechas, 4)).toBe(8);
		expect(precioDeCompra(mercader, flechas)).toBe(10);
	});

	test('sin valor o podrido | no vale nada', () => {
		const piedra = EntidadFactory.crearItem('piedra');
		const pan = EntidadFactory.crearItem('pan');
		pan.vence = -1;

		expect(valorDe(piedra)).toBe(0);
		expect(pan.podrido).toBe(true);
		expect(valorDe(pan)).toBe(0);
		expect(precioDeCompra(mercader, pan)).toBe(0);
	});

	test('las monedas | las del inventario', () => {
		darAlJugador('moneda', 7);

		expect(monedasDe(jugador)).toBe(7);
		expect(monedasDe(mercader)).toBe(100);
		expect(mercanciasDe(mercader).some((item) => item.id === 'moneda')).toBe(false);
	});

});

describe('Comprar y vender (COMR-4)', () => {

	test('comprar | pasa el item y las monedas, y avisa', () => {
		darAlJugador('moneda', 20);
		const honda = delMercader('honda');
		const avisos: unknown[] = [];
		Eventos.suscribir('comercio', (datos) => avisos.push(datos));

		expect(Acciones.comprar(jugador, mercader, honda)).toBe(true);

		expect(jugador.inventarioComp.items).toContain(honda);
		expect(mercanciasDe(mercader)).not.toContain(honda);
		expect(monedasDe(jugador)).toBe(14);
		expect(monedasDe(mercader)).toBe(106);
		expect(avisos).toEqual([{ actor: jugador, mercader, item: honda, cantidad: 1, precio: 6, tipo: 'compra' }]);
	});

	test('comprar parte de una pila | se junta con la que lleva', () => {
		darAlJugador('moneda', 20);
		darAlJugador('flecha', 5);

		Acciones.comprar(jugador, mercader, delMercader('flecha'), 10);

		expect(jugador.inventarioComp.items.find((item) => item.id === 'flecha').cantidad).toBe(15);
		expect(delMercader('flecha').cantidad).toBe(20);
		expect(monedasDe(jugador)).toBe(0);
	});

	test('vender | pasa el item y las monedas al revés', () => {
		const espada = darAlJugador('espada_corta');

		expect(Acciones.vender(jugador, mercader, espada)).toBe(true);

		expect(jugador.inventarioComp.items).not.toContain(espada);
		expect(mercanciasDe(mercader)).toContain(espada);
		expect(monedasDe(jugador)).toBe(16);
		expect(monedasDe(mercader)).toBe(84);
	});

});

describe('Lo que no se puede (COMR-2, COMR-3)', () => {

	test('sin monedas | no compra, y dice cuánto falta', () => {
		darAlJugador('moneda', 5);
		const pala = delMercader('pala');

		expect(motivoParaNoComprar(jugador, mercader, pala)).toBe('You need 23 coins; you have 5.');
		expect(Acciones.comprar(jugador, mercader, pala)).toBe(false);
		expect(mercanciasDe(mercader)).toContain(pala);
	});

	test('lejos | no comercia', () => {
		tile(6, 5).actor = null;
		tile(9, 5).actor = mercader;

		expect(motivoParaNoComerciar(jugador, mercader)).toBe('You have to be next to the merchant.');
	});

	test('con el mercader dormido | no comercia', () => {
		mercader.aiComp.hogar = local(6, 5);
		Tiempo.fijarTranscurrido(10 * 3_600_000);

		expect(motivoParaNoComerciar(jugador, mercader)).toBe('The merchant is asleep.');
	});

	test('con el mercader hostil | no comercia', () => {
		cambiarReputacion(jugador, 'aldeanos', -50);

		expect(motivoParaNoComerciar(jugador, mercader)).toBe('The merchant won\'t trade with you.');
	});

	test('con alguien que no comercia | no', () => {
		const aldeano = actorEn('aldeano', 4, 5);

		expect(motivoParaNoComerciar(jugador, aldeano)).toBe('They don\'t trade.');
	});

	test('vender monedas, algo sin valor o podrido | no', () => {
		const monedas = darAlJugador('moneda', 3);
		const piedra = darAlJugador('piedra');
		const pan = darAlJugador('pan');
		pan.vence = -1;

		expect(motivoParaNoVender(jugador, mercader, monedas)).toBe('Coins are what you pay with.');
		expect(motivoParaNoVender(jugador, mercader, piedra)).toBe('The merchant isn\'t interested in that.');
		expect(motivoParaNoVender(jugador, mercader, pan)).toBe('The merchant isn\'t interested in that.');
	});

	test('venderle más de lo que puede pagar | no', () => {
		const cota = darAlJugador('cota_malla');
		const pago = precioDeCompra(mercader, cota);
		Acciones.vender(jugador, mercader, darAlJugador('espada_larga'));

		expect(pago).toBe(48);
		expect(monedasDe(mercader)).toBe(68);
		Acciones.vender(jugador, mercader, darAlJugador('espada_larga'));
		expect(motivoParaNoVender(jugador, mercader, cota)).toBe('The merchant can\'t pay that much.');
	});

	test('comprar más de lo que carga | no', () => {
		darAlJugador('moneda', 500);
		agregarAlInventario(mercader, EntidadFactory.crearItem('tronco', 20));

		expect(motivoParaNoComprar(jugador, mercader, delMercader('tronco'))).toMatch(/^You can't carry that much: /);
	});

});

describe('Guardar y cargar', () => {

	test('conserva lo comprado y las monedas de los dos', () => {
		darAlJugador('moneda', 20);
		Acciones.comprar(jugador, mercader, delMercader('honda'));

		const jugadorCargado = deserializar(JSON.parse(JSON.stringify(serializar(jugador))));
		const mercaderCargado = deserializar(JSON.parse(JSON.stringify(serializar(mercader))));

		expect(jugadorCargado.inventarioComp.items.some((item) => item.id === 'honda')).toBe(true);
		expect(monedasDe(jugadorCargado)).toBe(14);
		expect(monedasDe(mercaderCargado)).toBe(106);
	});

});
