import Acciones from '../../src/entidades/acciones/Acciones';
import Actor from '../../src/entidades/Actor';
import EntidadFactory from '../../src/entidades/EntidadFactory';
import { itemEn, ponerEquipo } from '../../src/entidades/equipo';
import { agregarAlInventario } from '../../src/entidades/inventario';
import Item from '../../src/entidades/Item';
import {
	AVISO_DE_COMBUSTIBLE_MS, avanzarLuces, luzEncendida, motivoParaNoApagar, motivoParaNoEncender, motivoParaNoRecargar, radioDeLuz,
	tieneConQueEncender
} from '../../src/entidades/luces';
import { deserializar, serializar } from '../../src/entidades/serializacion';
import { FuentesDeLuz } from '../../src/mapa/fuentesDeLuz';
import Mapa from '../../src/mapa/Mapa';
import { EventManager } from '../../src/utils/event-manager/eventManager';
import { Eventos, EventosDeJuego } from '../../src/utils/eventos/Eventos';
import { calcularFOV, puedeVer } from '../../src/utils/FOV/FOV';
import { Tiempo } from '../../src/utils/tiempo/Tiempo';
import { actorEn, excavarArea, tile } from './AI-states/mapaDePrueba';

/** Las antorchas y los faroles (spec `specs/archivo/luz-y-fuego.md`, punto 3). Bajo tierra, a oscuras. */

const HORA = 60 * 60 * 1000;

function darle(actor: Actor, id: Parameters<typeof EntidadFactory.crearItem>[0], cantidad = 1): Item {
	return agregarAlInventario(actor, EntidadFactory.crearItem(id, cantidad));
}

function escuchar<T extends keyof EventosDeJuego>(tipo: T): EventosDeJuego[T][] {
	const recibidos: EventosDeJuego[T][] = [];
	Eventos.suscribir(tipo, (datos) => recibidos.push(datos));
	return recibidos;
}

let jugador: Actor;

beforeEach(() => {
	EventManager.reiniciar();
	Mapa.reiniciar();
	Tiempo.reiniciar();
	Eventos.reiniciar();
	excavarArea(0, 0, 20, 20);
	jugador = actorEn('jugador', 10, 10);
	// Sin lo que trae: cada test le da lo suyo.
	jugador.inventarioComp.items.length = 0;
});

describe('encender (ANT-2)', () => {

	test('con un yesquero | encender una antorcha del inventario se la pone en la mano secundaria, encendida', () => {
		darle(jugador, 'yesquero');
		const antorcha = darle(jugador, 'antorcha');
		const eventos = escuchar('encender');

		expect(Acciones.encender(jugador, antorcha)).toBe(true);

		expect(itemEn(jugador, 'manoSecundaria')).toBe(antorcha);
		expect(antorcha.encendida).toBe(true);
		expect(jugador.inventarioComp.items).not.toContain(antorcha);
		expect(luzEncendida(jugador)).toBe(antorcha);
		expect(radioDeLuz(jugador)).toBe(5);
		expect(FuentesDeLuz.esPortador(jugador)).toBe(true);
		expect(eventos).toEqual([{ actor: jugador, item: antorcha, quitados: [], recargada: false }]);
	});

	test('con un escudo puesto | lo quita, y cuesta las dos ranuras', () => {
		darle(jugador, 'yesquero');
		const escudo = EntidadFactory.crearItem('escudo_madera');
		ponerEquipo(jugador, escudo);
		const antorcha = darle(jugador, 'antorcha');

		Acciones.encender(jugador, antorcha);

		expect(jugador.inventarioComp.items).toContain(escudo);
		expect(jugador.aiComp.multiplicadorDeCosto).toBe(2);
	});

	test('la que ya tiene puesta | la enciende sin cambiar el costo', () => {
		darle(jugador, 'yesquero');
		const antorcha = EntidadFactory.crearItem('antorcha');
		ponerEquipo(jugador, antorcha);

		expect(Acciones.encender(jugador, antorcha)).toBe(true);
		expect(antorcha.encendida).toBe(true);
		expect(jugador.aiComp.multiplicadorDeCosto).toBe(1);
	});

	test('sin yesquero ni fuego al lado | no se puede, con el motivo', () => {
		const antorcha = darle(jugador, 'antorcha');

		expect(motivoParaNoEncender(jugador, antorcha)).toBe('You have nothing to light it with.');
		expect(Acciones.encender(jugador, antorcha)).toBe(false);
		expect(antorcha.encendida).toBe(false);
	});

	test('al lado de una fogata | se puede sin yesquero', () => {
		const antorcha = darle(jugador, 'antorcha');
		tile(11, 10).feature = EntidadFactory.obtenerDefinicion('fogata');

		expect(tieneConQueEncender(jugador)).toBe(true);
		expect(Acciones.encender(jugador, antorcha)).toBe(true);
	});

	test('con una antorcha encendida | se enciende otra luz (y la antorcha vuelve al inventario, apagada)', () => {
		darle(jugador, 'yesquero');
		const antorcha = darle(jugador, 'antorcha');
		Acciones.encender(jugador, antorcha);
		jugador.inventarioComp.items.splice(jugador.inventarioComp.items.findIndex((item) => item.idDefinicion === 'yesquero'), 1);
		const farol = darle(jugador, 'farol');

		expect(Acciones.encender(jugador, farol)).toBe(true);

		expect(farol.encendida).toBe(true);
		expect(antorcha.encendida).toBe(false);
		expect(jugador.inventarioComp.items).toContain(antorcha);
	});

	test('con un farol encendido | no sirve para encender (no prende fuego)', () => {
		const farol = EntidadFactory.crearItem('farol');
		ponerEquipo(jugador, farol);
		farol.encendida = true;
		const antorcha = darle(jugador, 'antorcha');

		expect(motivoParaNoEncender(jugador, antorcha)).toBe('You have nothing to light it with.');
	});

	test('una ya encendida, o algo que no es una luz | no se puede', () => {
		darle(jugador, 'yesquero');
		const antorcha = darle(jugador, 'antorcha');
		Acciones.encender(jugador, antorcha);

		expect(motivoParaNoEncender(jugador, antorcha)).toBe('The torch is already lit.');
		expect(motivoParaNoEncender(jugador, darle(jugador, 'pan'))).toBe('You can\'t light that.');
		expect(motivoParaNoEncender(jugador, EntidadFactory.crearItem('antorcha'))).toBe('You aren\'t carrying it.');
	});

	test('un farol vacío | sin aceite no se enciende; con aceite, se llena y se enciende', () => {
		darle(jugador, 'yesquero');
		const farol = darle(jugador, 'farol');
		farol.restante = 0;

		expect(motivoParaNoEncender(jugador, farol)).toBe('The lantern is empty.');

		const aceite = darle(jugador, 'aceite', 2);
		const eventos = escuchar('encender');

		expect(Acciones.encender(jugador, farol)).toBe(true);
		expect(farol.restante).toBe(4 * HORA);
		expect(aceite.cantidad).toBe(1);
		expect(eventos[0].recargada).toBe(true);
	});

});

describe('apagar (ANT-3)', () => {

	test('la antorcha encendida | se apaga y sigue puesta', () => {
		darle(jugador, 'yesquero');
		const antorcha = darle(jugador, 'antorcha');
		Acciones.encender(jugador, antorcha);
		const eventos = escuchar('apagar');

		expect(Acciones.apagar(jugador, antorcha)).toBe(true);

		expect(antorcha.encendida).toBe(false);
		expect(itemEn(jugador, 'manoSecundaria')).toBe(antorcha);
		expect(FuentesDeLuz.esPortador(jugador)).toBe(false);
		expect(eventos).toEqual([{ actor: jugador, item: antorcha }]);
	});

	test('una apagada | no se puede, con el motivo', () => {
		const antorcha = darle(jugador, 'antorcha');

		expect(motivoParaNoApagar(jugador, antorcha)).toBe('The torch isn\'t lit.');
		expect(Acciones.apagar(jugador, antorcha)).toBe(false);
	});

	test('ponerse el arco con la antorcha encendida | la deja apagada en el inventario', () => {
		darle(jugador, 'yesquero');
		const antorcha = darle(jugador, 'antorcha');
		Acciones.encender(jugador, antorcha);
		const arco = darle(jugador, 'arco_corto');

		Acciones.equipar(jugador, arco);

		expect(antorcha.encendida).toBe(false);
		expect(jugador.inventarioComp.items).toContain(antorcha);
		expect(FuentesDeLuz.esPortador(jugador)).toBe(false);
	});

	test('quitársela | se apaga', () => {
		darle(jugador, 'yesquero');
		const antorcha = darle(jugador, 'antorcha');
		Acciones.encender(jugador, antorcha);

		Acciones.desequipar(jugador, 'manoSecundaria');

		expect(antorcha.encendida).toBe(false);
	});

	test('un goblin muere con la antorcha encendida | queda en su tile, apagada', () => {
		const goblin = actorEn('goblin', 12, 12);
		darle(goblin, 'yesquero');
		const antorcha = darle(goblin, 'antorcha');
		Acciones.encender(goblin, antorcha);

		Acciones.morir(goblin);

		expect(tile(12, 12).items).toContain(antorcha);
		expect(antorcha.encendida).toBe(false);
		expect(FuentesDeLuz.esPortador(goblin)).toBe(false);
	});

});

describe('recargar (ANT-4)', () => {

	test('un farol a medias con aceite | se llena y gasta una unidad', () => {
		const farol = darle(jugador, 'farol');
		farol.restante = HORA;
		const aceite = darle(jugador, 'aceite', 3);
		const eventos = escuchar('recargar');

		expect(Acciones.recargar(jugador, farol)).toBe(true);

		expect(farol.restante).toBe(4 * HORA);
		expect(aceite.cantidad).toBe(2);
		expect(eventos).toEqual([{ actor: jugador, item: farol }]);
	});

	test('los motivos | no se recarga, está lleno, no hay aceite', () => {
		const farol = darle(jugador, 'farol');

		expect(motivoParaNoRecargar(jugador, darle(jugador, 'antorcha'))).toBe('It can\'t be refilled.');
		expect(motivoParaNoRecargar(jugador, farol)).toBe('It\'s already full.');
		farol.restante = HORA;
		expect(motivoParaNoRecargar(jugador, farol)).toBe('You have no flasks of lamp oil.');
		expect(Acciones.recargar(jugador, farol)).toBe(false);
	});

});

describe('se gastan (ANT-5)', () => {

	test('la antorcha | después de 1 h ya no está, y se emitió luzAgotada', () => {
		darle(jugador, 'yesquero');
		const antorcha = darle(jugador, 'antorcha');
		Acciones.encender(jugador, antorcha);
		const agotadas = escuchar('luzAgotada');

		avanzarLuces(jugador, HORA - 1000);
		expect(itemEn(jugador, 'manoSecundaria')).toBe(antorcha);

		avanzarLuces(jugador, 1000);

		expect(itemEn(jugador, 'manoSecundaria')).toBeUndefined();
		expect(jugador.inventarioComp.items).not.toContain(antorcha);
		expect(FuentesDeLuz.esPortador(jugador)).toBe(false);
		expect(agotadas).toEqual([{ actor: jugador, item: antorcha, consumida: true }]);
	});

	test('con 5 min de combustible | avisa una vez', () => {
		darle(jugador, 'yesquero');
		const antorcha = darle(jugador, 'antorcha');
		Acciones.encender(jugador, antorcha);
		const avisos = escuchar('luzPorAgotarse');

		avanzarLuces(jugador, HORA - AVISO_DE_COMBUSTIBLE_MS - 1000);
		expect(avisos).toHaveLength(0);
		avanzarLuces(jugador, 2000);
		avanzarLuces(jugador, 2000);

		expect(avisos).toEqual([{ actor: jugador, item: antorcha }]);
	});

	test('apagada | no se gasta', () => {
		const antorcha = EntidadFactory.crearItem('antorcha');
		ponerEquipo(jugador, antorcha);

		avanzarLuces(jugador, HORA);

		expect(antorcha.restante).toBe(HORA);
	});

	test('el farol | a las 4 h queda puesto, apagado y vacío; con aceite vuelve a durar 4 h', () => {
		darle(jugador, 'yesquero');
		const farol = darle(jugador, 'farol');
		Acciones.encender(jugador, farol);
		const agotadas = escuchar('luzAgotada');

		avanzarLuces(jugador, 4 * HORA);

		expect(itemEn(jugador, 'manoSecundaria')).toBe(farol);
		expect(farol.encendida).toBe(false);
		expect(farol.restante).toBe(0);
		expect(agotadas[0].consumida).toBe(false);

		darle(jugador, 'aceite');
		Acciones.recargar(jugador, farol);

		expect(farol.restante).toBe(4 * HORA);
	});

	test('en la cola de turnos | cada acción del portador gasta su costo', () => {
		darle(jugador, 'yesquero');
		const antorcha = darle(jugador, 'antorcha');
		Acciones.encender(jugador, antorcha);
		EventManager.agregar(jugador);

		EventManager.accionDelJugador((actor) => Acciones.esperar(actor));

		expect(antorcha.restante).toBeLessThanOrEqual(HORA - 900);
		expect(antorcha.restante).toBeGreaterThanOrEqual(HORA - 1100);
	});

});

describe('la luz que lleva (LUZ-2)', () => {

	test('con la antorcha encendida bajo tierra | ve a 5 tiles', () => {
		darle(jugador, 'yesquero');
		Acciones.encender(jugador, darle(jugador, 'antorcha'));

		calcularFOV(jugador);

		expect(jugador.visionComp.tilesVisibles.has(tile(15, 10))).toBe(true);
		expect(jugador.visionComp.tilesVisibles.has(tile(16, 10))).toBe(false);
	});

	test('un goblin a 9 tiles | ve al jugador con la antorcha y no sin ella', () => {
		const goblin = actorEn('goblin', 19, 10);
		calcularFOV(jugador);

		expect(puedeVer(goblin, jugador)).toBe(false);

		darle(jugador, 'yesquero');
		Acciones.encender(jugador, darle(jugador, 'antorcha'));
		calcularFOV(jugador);

		expect(puedeVer(goblin, jugador)).toBe(true);
	});

	test('el jugador se mueve con la antorcha | la luz va con él', () => {
		darle(jugador, 'yesquero');
		Acciones.encender(jugador, darle(jugador, 'antorcha'));
		calcularFOV(jugador);

		tile(10, 10).actor = null;
		tile(14, 10).actor = jugador;
		calcularFOV(jugador);

		expect(jugador.visionComp.tilesVisibles.has(tile(19, 10))).toBe(true);
	});

});

describe('guardar y cargar (ANT-1)', () => {

	test('una antorcha encendida a medias | conserva el estado y vuelve a iluminar', () => {
		darle(jugador, 'yesquero');
		const antorcha = darle(jugador, 'antorcha');
		Acciones.encender(jugador, antorcha);
		avanzarLuces(jugador, 20 * 60 * 1000);
		const datos = JSON.parse(JSON.stringify(serializar(jugador)));
		FuentesDeLuz.reiniciar();

		const copia = deserializar(datos) as Actor;

		const luz = itemEn(copia, 'manoSecundaria');
		expect(luz.encendida).toBe(true);
		expect(luz.restante).toBe(40 * 60 * 1000);
		expect(FuentesDeLuz.esPortador(copia)).toBe(true);
	});

	test('una antorcha nueva | no guarda el combustible ni el estado', () => {
		darle(jugador, 'antorcha');

		const datos = serializar(jugador);

		expect(datos.inventario.find((item) => item.definicion === 'antorcha')).toEqual({ definicion: 'antorcha', idInstancia: expect.any(Number) });
	});

});
