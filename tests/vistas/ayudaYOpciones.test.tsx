import { act, fireEvent, render, screen, within } from '@testing-library/react';
import React from 'react';
import { MemoryRouter, Route } from 'react-router-dom';
import Entidad from '../../src/entidades/Entidad';
import EntidadFactory from '../../src/entidades/EntidadFactory';
import Mapa from '../../src/mapa/Mapa';
import { obtenerLocal } from '../../src/mapa/Posicion';
import Tile from '../../src/mapa/Tile';
import { useStore } from '../../src/store/store';
import { EventManager } from '../../src/utils/event-manager/eventManager';
import { calcularFOV } from '../../src/utils/FOV/FOV';
import RNG from '../../src/utils/RNG/RNG';
import { Opciones } from '../../src/utils/opciones/Opciones';
import { capturarTeclado, reiniciarTeclado } from '../../src/vistas/componentes/teclado';
import CapaDeVentanas from '../../src/vistas/gamescreen/components/CapaDeVentanas';
import PlayerViewController from '../../src/vistas/gamescreen/controllers/PlayerViewController';
import { TECLAS_POR_DEFECTO, comandoDeTecla, teclasDe, usarTeclas } from '../../src/vistas/gamescreen/controllers/teclas';
import { sincronizarSidebar } from '../../src/vistas/gamescreen/utils/sincronizarSidebar';

/** En `z = 1` todo es pared salvo lo que se excava. */
function tile(x: number, y: number): Tile {
	return Mapa.obtenerTile(obtenerLocal({ x, y, z: 1 }));
}

let jugador: Entidad;

/** Como `GameScreenVC`: el controlador del jugador abajo, y las ventanas encima del mapa. */
function renderizar(): void {
	capturarTeclado((evento) => PlayerViewController.resolverKeyDown(evento), { alFondo: true });
	render(
		<MemoryRouter initialEntries={ ['/game screen'] }>
			<Route path="/game screen">
				<CapaDeVentanas />
			</Route>
		</MemoryRouter>
	);
}

/** Un `keydown` como lo da el navegador: el numpad se reconoce por `code` y el resto por `key`. */
function teclear(tecla: string): void {
	const numpad = /^Numpad\d$/.test(tecla);
	act(() => {
		fireEvent.keyDown(window, { key: numpad ? tecla.slice(-1) : tecla, code: numpad ? tecla : '' });
	});
}

function ventana(nombre: string): HTMLElement {
	return screen.getByRole('dialog', { name: nombre });
}

function opcion(nombre: RegExp): HTMLElement {
	return screen.getByRole('option', { name: nombre });
}

/** Desde el juego: abre las opciones, elige el comando y agrega la tecla. */
function agregarTecla(comando: RegExp, tecla: string): void {
	teclear('o');
	fireEvent.click(opcion(comando));
	fireEvent.click(opcion(/Add a key/));
	teclear(tecla);
}

beforeEach(() => {
	RNG.setSemilla('ayuda');
	Mapa.reiniciar();
	for (let x = 0; x <= 6; x++) {
		for (let y = 0; y <= 6; y++) {
			tile(x, y).terreno = EntidadFactory.obtenerDefinicion('dirt_floor');
			tile(x, y).actor = null;
		}
	}
	EventManager.reiniciar();
	jugador = EntidadFactory.crearEntidad('player');
	tile(1, 1).actor = jugador;
	useStore.getState().usarComoPlayer(jugador);
	useStore.setState({ mirada: null, accionPendiente: null, ventana: null, mensajesConsola: [], partidaTerminada: false });
	calcularFOV(jugador);
	reiniciarTeclado();
	localStorage.clear();
	usarTeclas(TECLAS_POR_DEFECTO);
});

afterAll(() => {
	localStorage.clear();
	usarTeclas(TECLAS_POR_DEFECTO);
});

describe('la ayuda (AYUDA-1)', () => {

	test('? | abre la ayuda con los comandos por grupo y sus teclas, sin consumir el turno', () => {
		renderizar();
		const turno = jugador.aiComp.proximoTurno;

		teclear('?');

		const ayuda = ventana('Help');
		expect(within(ayuda).getByRole('heading', { name: 'Movement' })).toBeInTheDocument();
		expect(within(ayuda).getByRole('heading', { name: 'Actions' })).toBeInTheDocument();
		expect(ayuda).toHaveTextContent('Pick up: g');
		expect(ayuda).toHaveTextContent('North: Num 8 ↑ k');
		expect(jugador.aiComp.proximoTurno).toBe(turno);
	});

	test('dice qué hace el mouse y que Escape sale', () => {
		renderizar();

		teclear('?');

		const ayuda = ventana('Help');
		expect(within(ayuda).getByRole('heading', { name: 'Mouse' })).toBeInTheDocument();
		expect(ayuda).toHaveTextContent(/Right click/);
		expect(ayuda).toHaveTextContent(/Hover/);
		expect(ayuda).toHaveTextContent(/Esc/);
	});

	test.each(['?', 'Escape'])('%s con la ayuda abierta | la cierra', (tecla) => {
		renderizar();
		teclear('?');

		teclear(tecla);

		expect(useStore.getState().ventana).toBeNull();
	});

	test('el menú de acciones, Ayuda | la abre', () => {
		renderizar();

		act(() => useStore.getState().setVentana({ tipo: 'acciones' }));
		fireEvent.click(screen.getByRole('option', { name: /^Help/ }));

		expect(ventana('Help')).toBeInTheDocument();
	});

	test('desde la ayuda, "Cambiar las teclas" | abre las opciones', () => {
		renderizar();
		teclear('?');

		fireEvent.click(opcion(/Change the keys/));

		expect(ventana('Options')).toBeInTheDocument();
	});

	test('después de reasignar recoger a w | la ayuda dice "Recoger: p" y w recoge', () => {
		renderizar();
		agregarTecla(/^Pick up/, 'w');
		fireEvent.click(opcion(/Remove g/));
		teclear('Escape');
		teclear('Escape');
		expect(useStore.getState().ventana).toBeNull();

		teclear('?');
		expect(ventana('Help')).toHaveTextContent('Pick up: w');
		teclear('Escape');

		const daga = EntidadFactory.crearItem('rusty_dagger');
		tile(1, 1).agregarItem(daga);
		teclear('w');

		expect(jugador.inventarioComp.items).toContain(daga);
	});

});

describe('las opciones: teclas (AYUDA-2, AYUDA-3)', () => {

	test('o | abre las opciones con la sección Teclas y cada comando con sus teclas', () => {
		renderizar();

		teclear('o');

		const opciones = ventana('Options');
		expect(within(opciones).getByRole('heading', { name: 'Keys' })).toBeInTheDocument();
		expect(opcion(/^Pick up/)).toHaveTextContent('g');
		expect(opcion(/^Wait a turn/)).toHaveTextContent('Num 5 s');
	});

	test.each(['o', 'Escape'])('%s con las opciones abiertas | las cierra', (tecla) => {
		renderizar();
		teclear('o');

		teclear(tecla);

		expect(useStore.getState().ventana).toBeNull();
	});

	test('el menú de acciones, Opciones | las abre, también con la partida terminada', () => {
		renderizar();
		act(() => {
			EventManager.terminarPartida();
			sincronizarSidebar();
		});

		act(() => useStore.getState().setVentana({ tipo: 'acciones' }));
		const opciones = screen.getByRole('option', { name: /^Options/ });
		expect(opciones).not.toHaveAttribute('aria-disabled');
		expect(opciones).toHaveTextContent('(o)');
		fireEvent.click(opciones);

		expect(ventana('Options')).toBeInTheDocument();
	});

	test('Escape y ? no aparecen como reasignables', () => {
		renderizar();
		teclear('o');

		expect(opcion(/^Help/)).toHaveAttribute('aria-disabled', 'true');
		expect(opcion(/^Help/)).toHaveTextContent('?');
		expect(opcion(/^Exit/)).toHaveAttribute('aria-disabled', 'true');
		expect(opcion(/^Exit/)).toHaveTextContent('Esc');
	});

	test('agregar una tecla | pide que se pulse una, y la suma al comando', () => {
		renderizar();
		teclear('o');
		fireEvent.click(opcion(/^Pick up/));
		fireEvent.click(opcion(/Add a key/));

		expect(ventana('Options')).toHaveTextContent('Press a key');
		teclear('w');

		expect(teclasDe('recoger')).toEqual(['g', 'w']);
		expect(ventana('Options')).not.toHaveTextContent('Press a key');
		expect(opcion(/Remove w/)).toBeInTheDocument();
	});

	test('pidiendo una tecla, Escape | cancela sin cerrar las opciones', () => {
		renderizar();
		teclear('o');
		fireEvent.click(opcion(/^Pick up/));
		fireEvent.click(opcion(/Add a key/));

		teclear('Escape');

		expect(ventana('Options')).not.toHaveTextContent('Press a key');
		expect(teclasDe('recoger')).toEqual(['g']);
		expect(opcion(/Add a key/)).toBeInTheDocument();
	});

	test('pidiendo una tecla, ? | dice que es de la ayuda y sigue esperando', () => {
		renderizar();
		teclear('o');
		fireEvent.click(opcion(/^Pick up/));
		fireEvent.click(opcion(/Add a key/));

		teclear('?');

		expect(ventana('Options')).toHaveTextContent(/Help/);
		expect(ventana('Options')).toHaveTextContent('Press a key');
		expect(comandoDeTecla('?')).toBe('ayuda');
	});

	test('con el teclado: flechas, Enter y la tecla | también se reasigna', () => {
		renderizar();
		teclear('o');
		const indice = screen.getAllByRole('option').findIndex((o) => /^Pick up/.test(o.textContent));
		for (let i = 0; i < indice; i++) teclear('ArrowDown');
		teclear('Enter');
		teclear('Enter');
		teclear('w');

		expect(teclasDe('recoger')).toEqual(['g', 'w']);
	});

	test('Escape en las teclas de un comando | vuelve a la lista de comandos', () => {
		renderizar();
		teclear('o');
		fireEvent.click(opcion(/^Pick up/));

		teclear('Escape');

		expect(ventana('Options')).toBeInTheDocument();
		expect(opcion(/^Wait a turn/)).toBeInTheDocument();
	});

	test('asignar g a esperar | pide confirmación; con Sí, g espera y recoger queda sin g', () => {
		renderizar();
		agregarTecla(/^Wait a turn/, 'g');

		expect(screen.getByRole('alertdialog')).toHaveTextContent(/Pick up/);
		fireEvent.click(screen.getByRole('button', { name: /Yes/ }));
		teclear('Escape');
		teclear('Escape');
		const turno = jugador.aiComp.proximoTurno;
		teclear('g');

		expect(teclasDe('recoger')).not.toContain('g');
		expect(jugador.aiComp.proximoTurno).toBeGreaterThan(turno);
		expect(jugador.posicion).toEqual(tile(1, 1).posicion);
	});

	test('asignar g a esperar y No | no cambia nada y las opciones siguen abiertas', () => {
		renderizar();
		agregarTecla(/^Wait a turn/, 'g');

		teclear('Escape');

		expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
		expect(comandoDeTecla('g')).toBe('recoger');
		expect(ventana('Options')).toBeInTheDocument();
	});

	test('con la confirmación abierta | las demás teclas no llegan a la lista', () => {
		renderizar();
		agregarTecla(/^Wait a turn/, 'g');

		teclear('ArrowDown');
		teclear('w');

		expect(screen.getByRole('alertdialog')).toBeInTheDocument();
		expect(teclasDe('esperar')).toEqual(['Numpad5', 's']);
	});

	test('"Restaurar las teclas por defecto" | pide confirmación y vuelve al mapa por defecto', () => {
		renderizar();
		agregarTecla(/^Wait a turn/, 'w');
		teclear('Escape');

		fireEvent.click(opcion(/Restore/));
		expect(screen.getByRole('alertdialog')).toHaveTextContent(/Restore/);
		fireEvent.click(screen.getByRole('button', { name: /Yes/ }));

		expect(teclasDe('esperar')).toEqual(['Numpad5', 's']);
		expect(opcion(/^Wait a turn/)).not.toHaveTextContent(/\bp\b/);
	});

	test('el menú de acciones | muestra la tecla nueva', () => {
		renderizar();
		agregarTecla(/^Pick up/, 'w');
		fireEvent.click(opcion(/Remove g/));
		act(() => useStore.getState().setVentana({ tipo: 'acciones' }));

		expect(screen.getByRole('option', { name: /^Pick up/ })).toHaveTextContent('(w)');
	});

});

describe('las opciones: pantalla (TAM-1)', () => {

	afterEach(() => {
		localStorage.clear();
		Opciones.cargar();
	});

	function tamaño(): HTMLElement {
		return within(ventana('Options')).getByText(/Text size/);
	}

	test('o | la sección Pantalla muestra el tamaño del texto', () => {
		Opciones.cargar();
		renderizar();

		teclear('o');

		expect(within(ventana('Options')).getByRole('heading', { name: 'Display' })).toBeInTheDocument();
		expect(tamaño()).toHaveTextContent('100%');
	});

	test('"Agrandar el texto" | lo cambia enseguida, en la raíz del documento y en la ventana', () => {
		Opciones.cargar();
		renderizar();
		teclear('o');

		fireEvent.click(screen.getByRole('button', { name: /Larger text/ }));

		expect(Opciones.tamañoDelTexto()).toBe(125);
		expect(document.documentElement.style.fontSize).toBe('125%');
		expect(tamaño()).toHaveTextContent('125%');
	});

	test('+ y - | lo agrandan y lo achican, sin cerrar las opciones', () => {
		Opciones.cargar();
		renderizar();
		teclear('o');

		teclear('+');
		teclear('+');
		expect(Opciones.tamañoDelTexto()).toBe(150);
		teclear('-');

		expect(Opciones.tamañoDelTexto()).toBe(125);
		expect(ventana('Options')).toBeInTheDocument();
	});

	test('en el extremo | el botón está deshabilitado con el motivo, y la tecla no hace nada', () => {
		Opciones.cambiarTamañoDelTexto(150);
		renderizar();
		teclear('o');

		const agrandar = screen.getByRole('button', { name: /Larger text/ });
		expect(agrandar).toBeDisabled();
		expect(agrandar).toHaveAttribute('title', expect.stringMatching(/largest/));
		teclear('+');
		expect(Opciones.tamañoDelTexto()).toBe(150);
		expect(screen.getByRole('button', { name: /Smaller text/ })).toBeEnabled();
	});

	test('pidiendo una tecla | + se asigna al comando y no cambia el texto', () => {
		Opciones.cargar();
		renderizar();
		teclear('o');
		fireEvent.click(opcion(/^Pick up/));
		fireEvent.click(opcion(/Add a key/));

		teclear('+');

		expect(teclasDe('recoger')).toEqual(['g', '+']);
		expect(Opciones.tamañoDelTexto()).toBe(100);
	});

});

describe('las opciones: los efectos del tiempo', () => {

	afterEach(() => {
		localStorage.clear();
		Opciones.cargar();
	});

	function fila(): HTMLElement {
		return within(ventana('Options')).getByText(/Weather effects/);
	}

	test('o | la sección Pantalla dice que se ven', () => {
		Opciones.cargar();
		renderizar();

		teclear('o');

		expect(fila()).toHaveTextContent(/on$/);
	});

	test('"Turn off" | los apaga enseguida, se guarda, y el botón pasa a "Turn on"', () => {
		Opciones.cargar();
		renderizar();
		teclear('o');

		fireEvent.click(screen.getByRole('button', { name: /Turn off/ }));

		expect(Opciones.efectosDelTiempo()).toBe(false);
		expect(fila()).toHaveTextContent(/off$/);
		expect(screen.getByRole('button', { name: /Turn on/ })).toBeInTheDocument();
	});

	test('w | los apaga y los prende, sin cerrar las opciones', () => {
		Opciones.cargar();
		renderizar();
		teclear('o');

		teclear('w');
		expect(Opciones.efectosDelTiempo()).toBe(false);
		teclear('w');

		expect(Opciones.efectosDelTiempo()).toBe(true);
		expect(ventana('Options')).toBeInTheDocument();
	});

});
