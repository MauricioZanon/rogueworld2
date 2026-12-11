import { soloConPan } from '../inventarioDePrueba';
import { act, fireEvent, render, screen, within } from '@testing-library/react';
import React from 'react';
import { MemoryRouter, Route } from 'react-router-dom';
import Acciones from '../../src/entidades/acciones/Acciones';
import Actor from '../../src/entidades/Actor';
import EntidadFactory from '../../src/entidades/EntidadFactory';
import Item from '../../src/entidades/Item';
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
import { opcionesDelMenu } from '../../src/vistas/gamescreen/controllers/menuContextual';
import PlayerViewController from '../../src/vistas/gamescreen/controllers/PlayerViewController';
import { describirParaElJugador } from '../../src/vistas/gamescreen/utils/describirTile';
import { escucharItems } from '../../src/vistas/gamescreen/utils/mensajesDeItems';
import { sincronizarSidebar } from '../../src/vistas/gamescreen/utils/sincronizarSidebar';

/** En `z = 1` todo es pared salvo lo que se excava. */
function tile(x: number, y: number): Tile {
	return Mapa.obtenerTile(obtenerLocal({ x, y, z: 1 }));
}

function pila(id: string, cantidad: number): Item {
	return EntidadFactory.crearItem(id as IdEntidad, cantidad);
}

let jugador: Actor;

/** Como `GameScreenVC`: el controlador del jugador es el dueño del teclado de abajo, y las ventanas se dibujan encima. */
function renderizar(): void {
	capturarTeclado((evento) => PlayerViewController.resolverKeyDown(evento, jest.fn()), { alFondo: true });
	render(
		<MemoryRouter initialEntries={ ['/game screen'] }>
			<Route path="/game screen" component={ CapaDeVentanas } />
		</MemoryRouter>
	);
}

function teclear(tecla: string): void {
	fireEvent.keyDown(window, { key: tecla, code: '' });
}

function mensajes(): string[] {
	return useStore.getState().mensajesConsola.map((mensaje) => mensaje.getMensaje().map((parte) => parte.texto).join(''));
}

function selector(): HTMLElement | null {
	return screen.queryByRole('textbox', { name: 'Amount' });
}

function flechasLlevadas(): number {
	return jugador.inventarioComp.items.find((item) => item.id === 'flecha')?.cantidad ?? 0;
}

beforeEach(() => {
	RNG.setSemilla('pilas en la interfaz');
	Mapa.reiniciar();
	for (let x = 0; x <= 6; x++) {
		for (let y = 0; y <= 6; y++) {
			tile(x, y).terreno = EntidadFactory.obtenerDefinicion('piso_tierra');
			tile(x, y).actor = null;
		}
	}
	EventManager.reiniciar();
	Eventos.reiniciar();
	jugador = soloConPan(EntidadFactory.crearEntidad('jugador'));
	tile(1, 1).actor = jugador;
	useStore.getState().usarComoPlayer(jugador);
	useStore.setState({ mirada: null, accionPendiente: null, ventana: null, mensajesConsola: [], itemsAqui: [] });
	calcularFOV(jugador);
	reiniciarTeclado();
});

describe('la cantidad en lo que nombra un item (PILI-1)', () => {

	test('el inventario | muestra "20 arrows"', () => {
		jugador.inventarioComp.items.push(pila('flecha', 20));
		renderizar();

		teclear('i');

		expect(screen.getByRole('option', { name: /20 arrows/ })).toBeInTheDocument();
	});

	test('Aquí hay y la descripción del tile | "10 arrows"', () => {
		tile(1, 1).agregarItem(pila('flecha', 10));

		sincronizarSidebar();

		expect(useStore.getState().itemsAqui).toEqual(['10 arrows']);
		expect(describirParaElJugador(tile(1, 1).posicion, jugador)).toContain('10 arrows');
	});

	test('los mensajes | la cantidad movida', () => {
		const dejarDeEscuchar = escucharItems();
		const flechas = pila('flecha', 10);
		tile(1, 1).agregarItem(flechas);

		Acciones.recoger(jugador, flechas, 5);
		Acciones.soltar(jugador, jugador.inventarioComp.items[1], 1);
		dejarDeEscuchar();

		expect(mensajes()).toEqual(['You drop: arrow.', 'You pick up: 5 arrows.']);
	});

});

describe('soltar una pila desde el inventario (PILI-3)', () => {

	function abrirSoltarFlechas(): void {
		renderizar();
		teclear('i');
		fireEvent.click(screen.getByRole('option', { name: /20 arrows/ }));
		fireEvent.click(screen.getByRole('option', { name: /Drop/ }));
	}

	beforeEach(() => {
		jugador.inventarioComp.items.push(pila('flecha', 20));
	});

	test('Soltar sobre 20 flechas | muestra el selector con todas', () => {
		abrirSoltarFlechas();

		expect((selector() as HTMLInputElement).value).toBe('20');
	});

	test('aceptar con 5 | suelta 5, consume el turno y cierra el inventario', () => {
		const turno = jugador.aiComp.proximoTurno;
		abrirSoltarFlechas();

		teclear('5');
		teclear('Enter');

		expect(tile(1, 1).itemDeArriba.cantidad).toBe(5);
		expect(flechasLlevadas()).toBe(15);
		expect(jugador.aiComp.proximoTurno).toBeGreaterThan(turno);
		expect(useStore.getState().ventana).toBeNull();
	});

	test('Escape | vuelve a la lista con el inventario abierto', () => {
		abrirSoltarFlechas();

		teclear('Escape');

		expect(selector()).toBeNull();
		expect(screen.getByRole('dialog', { name: 'Inventory' })).toBeInTheDocument();
		expect(flechasLlevadas()).toBe(20);
	});

	test('Soltar sobre el pan (un item) | lo suelta sin preguntar', () => {
		renderizar();
		teclear('i');

		fireEvent.click(screen.getByRole('option', { name: /bread/ }));
		fireEvent.click(screen.getByRole('option', { name: /Drop/ }));

		expect(selector()).toBeNull();
		expect(tile(1, 1).itemDeArriba.id).toBe('pan');
	});

	test('en el modo soltar, elegir la pila | muestra el selector', () => {
		renderizar();
		teclear('d');

		fireEvent.click(within(screen.getByRole('dialog')).getByRole('option', { name: /20 arrows/ }));

		expect(selector()).not.toBeNull();
	});

});

describe('recoger una parte desde el menú contextual (PILI-4)', () => {

	function abrirMenu(): void {
		act(() => {
			useStore.getState().setVentana({ tipo: 'menuContextual', posicion: { ...tile(1, 1).posicion }, punto: { x: 0, y: 0, ancho: 500, alto: 500 } });
		});
	}

	test('con 10 flechas | "Recoger 10 arrows" y "Pick up some…"', () => {
		tile(1, 1).agregarItem(pila('flecha', 10));

		const textos = opcionesDelMenu(tile(1, 1).posicion).map((opcion) => opcion.texto);

		expect(textos.slice(0, 2)).toEqual(['Pick up 10 arrows', 'Pick up some…']);
	});

	test('con una daga | no hay "Pick up some…"', () => {
		tile(1, 1).agregarItem(EntidadFactory.crearItem('daga_oxidada'));

		expect(opcionesDelMenu(tile(1, 1).posicion).map((opcion) => opcion.id)).not.toContain('recogerParte');
	});

	test('elegirla | abre el selector; aceptar con 4 recoge 4', () => {
		tile(1, 1).agregarItem(pila('flecha', 10));
		renderizar();
		abrirMenu();

		fireEvent.click(screen.getByRole('option', { name: /Pick up some/ }));
		expect(selector()).not.toBeNull();
		teclear('4');
		teclear('Enter');

		expect(flechasLlevadas()).toBe(4);
		expect(tile(1, 1).itemDeArriba.cantidad).toBe(6);
		expect(useStore.getState().ventana).toBeNull();
	});

	test('Escape en el selector | cierra la ventana sin recoger', () => {
		tile(1, 1).agregarItem(pila('flecha', 10));
		renderizar();
		abrirMenu();
		fireEvent.click(screen.getByRole('option', { name: /Pick up some/ }));

		teclear('Escape');

		expect(useStore.getState().ventana).toBeNull();
		expect(flechasLlevadas()).toBe(0);
	});

});
