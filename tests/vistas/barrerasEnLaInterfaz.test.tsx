import { fireEvent, render, screen } from '@testing-library/react';
import React from 'react';
import { MemoryRouter, Route } from 'react-router-dom';
import Acciones from '../../src/entidades/acciones/Acciones';
import { intentarForzar } from '../../src/entidades/acciones/Cerraduras';
import Actor from '../../src/entidades/Actor';
import EntidadFactory from '../../src/entidades/EntidadFactory';
import { agregarAlInventario } from '../../src/entidades/inventario';
import Item from '../../src/entidades/Item';
import { RADIO_DEL_RUIDO_DE_ROMPER } from '../../src/entidades/romper';
import { hacerRuido } from '../../src/entidades/ruido';
import { NORTE } from '../../src/mapa/Direcciones';
import Mapa from '../../src/mapa/Mapa';
import { obtenerLocal } from '../../src/mapa/Posicion';
import Tile from '../../src/mapa/Tile';
import { useStore } from '../../src/store/store';
import { IdEntidad } from '../../src/types/types';
import { EventManager } from '../../src/utils/event-manager/eventManager';
import { Eventos } from '../../src/utils/eventos/Eventos';
import { calcularFOV } from '../../src/utils/FOV/FOV';
import RNG from '../../src/utils/RNG/RNG';
import { capturarTeclado, reiniciarTeclado } from '../../src/vistas/componentes/teclado';
import CapaDeVentanas from '../../src/vistas/gamescreen/components/CapaDeVentanas';
import { moverse } from '../../src/vistas/gamescreen/controllers/accionesDelJugador';
import { COMANDOS } from '../../src/vistas/gamescreen/controllers/comandos';
import PlayerViewController from '../../src/vistas/gamescreen/controllers/PlayerViewController';
import { teclasDe } from '../../src/vistas/gamescreen/controllers/teclas';
import { describirParaElJugador } from '../../src/vistas/gamescreen/utils/describirTile';
import { escucharBarreras, mensajeDeForzar } from '../../src/vistas/gamescreen/utils/mensajesDeBarreras';
import { conTodoIluminado } from '../luzDePrueba';

conTodoIluminado();

/**
 * Las cerraduras y las barreras en la interfaz (spec `specs/archivo/cerraduras-y-barreras.md`, punto 7). En `z = 1`, un piso de 0 a 20
 * con una pared en `y = 9` y una puerta en (10, 9); el jugador está al sur, en (10, 10).
 */

function tile(x: number, y: number): Tile {
	return Mapa.obtenerTile(obtenerLocal({ x, y, z: 1 }));
}

function poner(x: number, y: number, terreno: IdEntidad): Tile {
	const elTile = tile(x, y);
	elTile.terreno = EntidadFactory.obtenerDefinicion(terreno);
	return elTile;
}

function darle(id: IdEntidad, cantidad = 1): Item {
	return agregarAlInventario(jugador, EntidadFactory.crearItem(id, cantidad));
}

function ultimoMensaje(): string | undefined {
	return useStore.getState().mensajesConsola[0]?.getMensaje().map((parte) => parte.texto).join('');
}

function teclear(tecla: string): void {
	const numpad = /^Numpad\d$/.test(tecla);
	fireEvent.keyDown(window, { key: numpad ? tecla.slice(-1) : tecla, code: numpad ? tecla : '', shiftKey: tecla.length === 1 && tecla !== tecla.toLowerCase() });
}

function renderizar(): void {
	capturarTeclado((evento) => PlayerViewController.resolverKeyDown(evento, jest.fn()), { alFondo: true });
	render(
		<MemoryRouter initialEntries={ ['/game screen'] }>
			<Route path="/game screen" component={ CapaDeVentanas } />
		</MemoryRouter>
	);
}

let jugador: Actor;
let puerta: Tile;
let dejarDeEscuchar: () => void;

beforeEach(() => {
	RNG.setSemilla('barreras en la interfaz');
	Mapa.reiniciar();
	Eventos.reiniciar();
	for (let x = 0; x <= 20; x++) {
		for (let y = 0; y <= 20; y++) {
			poner(x, y, y === 9 ? 'pared_tierra' : 'piso_tierra');
			tile(x, y).actor = null;
		}
	}
	puerta = poner(10, 9, 'puerta_mausoleo_con_llave');
	EventManager.reiniciar();
	jugador = EntidadFactory.crearEntidad('jugador');
	jugador.inventarioComp.items.length = 0;
	tile(10, 10).actor = jugador;
	useStore.getState().usarComoPlayer(jugador);
	useStore.setState({ mirada: null, accionPendiente: null, ventana: null, mensajesConsola: [] });
	calcularFOV(jugador);
	reiniciarTeclado();
	dejarDeEscuchar = escucharBarreras();
	EventManager.avanzar();
});

afterEach(() => {
	dejarDeEscuchar();
	jest.restoreAllMocks();
});

describe('moverse contra una puerta que no se abre (BARI-1)', () => {

	test('contra la puerta con llave, sin la llave, la consola dice que está cerrada con llave', () => {
		moverse(NORTE);

		expect(ultimoMensaje()).toMatch(/^It's locked\./);
	});

	test('contra una trabada del otro lado, que está trabada del otro lado', () => {
		poner(10, 9, 'puerta_trabada_norte');

		moverse(NORTE);

		expect(ultimoMensaje()).toBe('It\'s barred from the other side.');
	});

	test('contra una pared, nada', () => {
		poner(10, 9, 'pared_tierra');

		moverse(NORTE);

		expect(ultimoMensaje()).toBeUndefined();
	});

});

describe('el comando interactuar (BARI-2)', () => {

	test('tiene la tecla I', () => {
		expect(teclasDe('interactuar')).toEqual(['I']);
		expect(COMANDOS.interactuar.nombre).toBe('Interact');
	});

	test('con una sola puerta cerca, abre su menú contextual centrado, con lo que se puede hacer', () => {
		renderizar();

		teclear('I');

		expect(useStore.getState().ventana).toEqual({ tipo: 'menuContextual', posicion: puerta.posicion });
		expect(screen.getByText('Pry the door open')).toBeTruthy();
	});

	test('sin nada cerca, lo dice', () => {
		poner(10, 9, 'pared_tierra');

		COMANDOS.interactuar.ejecutar();

		expect(ultimoMensaje()).toBe('There\'s nothing to interact with nearby.');
		expect(useStore.getState().ventana).toBeNull();
	});

	test('con varias cosas cerca, pide la dirección; la tecla de esperar elige el propio tile', () => {
		renderizar();
		tile(10, 10).feature = EntidadFactory.obtenerDefinicion('palanca_arriba');

		teclear('I');
		expect(useStore.getState().accionPendiente?.accion).toBe('interactuar');
		teclear('s');

		expect(useStore.getState().ventana).toEqual({ tipo: 'menuContextual', posicion: tile(10, 10).posicion });
		expect(screen.getByText('Pull the lever')).toBeTruthy();
	});

	test('con varias, una tecla de dirección elige ese tile', () => {
		renderizar();
		tile(10, 10).feature = EntidadFactory.obtenerDefinicion('palanca_arriba');

		teclear('I');
		teclear('Numpad8');

		expect(useStore.getState().ventana).toEqual({ tipo: 'menuContextual', posicion: puerta.posicion });
	});

});

describe('la consola (BARI-3)', () => {

	test('abrir y cerrar con la llave, y destrabar', () => {
		darle('llave_mausoleo');

		Acciones.abrirConLlave(jugador, puerta);
		expect(ultimoMensaje()).toBe('You unlock the door with the mausoleum key.');

		Acciones.cerrarConLlave(jugador, puerta);
		expect(ultimoMensaje()).toBe('You lock the door.');

		poner(10, 9, 'puerta_trabada_sur');
		Acciones.destrabar(jugador, puerta);
		expect(ultimoMensaje()).toBe('You unbar the door.');
	});

	test('los intentos de forzar', () => {
		expect(mensajeDeForzar(true, true, false)).toBe('You pick the lock.');
		expect(mensajeDeForzar(true, false, false)).toBe('You fail to pick the lock.');
		expect(mensajeDeForzar(true, false, true)).toBe('You fail to pick the lock. Your lockpick breaks.');
		expect(mensajeDeForzar(false, true, false)).toBe('You pry the door open, breaking the lock.');
		expect(mensajeDeForzar(false, false, false)).toBe('You fail to pry the door open.');

		darle('ganzua');
		jest.spyOn(RNG, 'getRandom').mockReturnValueOnce(0.1);
		intentarForzar(jugador, puerta, 'ganzua');
		expect(ultimoMensaje()).toBe('You pick the lock.');
	});

	test('la palanca', () => {
		tile(10, 10).feature = EntidadFactory.obtenerDefinicion('palanca_arriba');

		Acciones.accionar(jugador, tile(10, 10));

		expect(ultimoMensaje()).toBe('You pull the lever.');
	});

	test('un zombi que se ve rompe la puerta; un ruido que no se ve, a su distancia, se oye', () => {
		poner(10, 9, 'puerta_cerrada');
		const zombi = EntidadFactory.crearEntidad('zombi');
		tile(11, 10).actor = zombi;
		jest.spyOn(RNG, 'getRandom').mockReturnValueOnce(0);

		Acciones.golpearPuerta(zombi, puerta);

		expect(ultimoMensaje()).toBe('The zombie breaks down the door!');

		useStore.setState({ mensajesConsola: [] });
		hacerRuido(tile(0, 0), RADIO_DEL_RUIDO_DE_ROMPER, zombi);
		expect(ultimoMensaje()).toBe('You hear a loud crash.');
	});

});

describe('describirTile de una puerta trabada (BARI-4)', () => {

	test('dice de qué lado está la tranca', () => {
		poner(10, 9, 'puerta_trabada_sur');
		expect(describirParaElJugador(puerta.posicion, jugador)).toContain('The bar is on this side.');

		poner(10, 9, 'puerta_trabada_norte');
		expect(describirParaElJugador(puerta.posicion, jugador)).toContain('It\'s barred from the other side.');
	});

});
