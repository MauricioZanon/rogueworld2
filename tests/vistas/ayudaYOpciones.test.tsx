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
import BarraDeAcciones from '../../src/vistas/gamescreen/components/BarraDeAcciones';
import CapaDeVentanas from '../../src/vistas/gamescreen/components/CapaDeVentanas';
import PlayerViewController from '../../src/vistas/gamescreen/controllers/PlayerViewController';
import { TECLAS_POR_DEFECTO, comandoDeTecla, teclasDe, usarTeclas } from '../../src/vistas/gamescreen/controllers/teclas';
import { sincronizarSidebar } from '../../src/vistas/gamescreen/utils/sincronizarSidebar';

/** En `z = 1` todo es pared salvo lo que se excava. */
function tile(x: number, y: number): Tile {
	return Mapa.obtenerTile(obtenerLocal({ x, y, z: 1 }));
}

let jugador: Entidad;

/** Como `GameScreenVC`: el controlador del jugador abajo, las ventanas encima del mapa y la barra debajo. */
function renderizar(): void {
	capturarTeclado((evento) => PlayerViewController.resolverKeyDown(evento), { alFondo: true });
	render(
		<MemoryRouter initialEntries={ ['/game screen'] }>
			<Route path="/game screen">
				<CapaDeVentanas />
				<BarraDeAcciones />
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
	fireEvent.click(opcion(/Agregar una tecla/));
	teclear(tecla);
}

beforeEach(() => {
	RNG.setSemilla('ayuda');
	Mapa.reiniciar();
	for (let x = 0; x <= 6; x++) {
		for (let y = 0; y <= 6; y++) {
			tile(x, y).terreno = EntidadFactory.obtenerDefinicion('piso_tierra');
			tile(x, y).actor = null;
		}
	}
	EventManager.reiniciar();
	jugador = EntidadFactory.crearEntidad('jugador');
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

		const ayuda = ventana('Ayuda');
		expect(within(ayuda).getByRole('heading', { name: 'Moverse' })).toBeInTheDocument();
		expect(within(ayuda).getByRole('heading', { name: 'Acciones' })).toBeInTheDocument();
		expect(ayuda).toHaveTextContent('Recoger: g');
		expect(ayuda).toHaveTextContent('Norte: Num 8 ↑ k');
		expect(jugador.aiComp.proximoTurno).toBe(turno);
	});

	test('dice qué hace el mouse y que Escape sale', () => {
		renderizar();

		teclear('?');

		const ayuda = ventana('Ayuda');
		expect(within(ayuda).getByRole('heading', { name: 'Mouse' })).toBeInTheDocument();
		expect(ayuda).toHaveTextContent(/Clic derecho/);
		expect(ayuda).toHaveTextContent(/Pasar el mouse/);
		expect(ayuda).toHaveTextContent(/Esc/);
	});

	test.each(['?', 'Escape'])('%s con la ayuda abierta | la cierra', (tecla) => {
		renderizar();
		teclear('?');

		teclear(tecla);

		expect(useStore.getState().ventana).toBeNull();
	});

	test('el botón Ayuda de la barra | la abre', () => {
		renderizar();

		fireEvent.click(screen.getByRole('button', { name: /^Ayuda/ }));

		expect(ventana('Ayuda')).toBeInTheDocument();
	});

	test('desde la ayuda, "Cambiar las teclas" | abre las opciones', () => {
		renderizar();
		teclear('?');

		fireEvent.click(opcion(/Cambiar las teclas/));

		expect(ventana('Opciones')).toBeInTheDocument();
	});

	test('después de reasignar recoger a p | la ayuda dice "Recoger: p" y p recoge', () => {
		renderizar();
		agregarTecla(/^Recoger/, 'p');
		fireEvent.click(opcion(/Quitar g/));
		teclear('Escape');
		teclear('Escape');
		expect(useStore.getState().ventana).toBeNull();

		teclear('?');
		expect(ventana('Ayuda')).toHaveTextContent('Recoger: p');
		teclear('Escape');

		const daga = EntidadFactory.crearItem('daga_oxidada');
		tile(1, 1).agregarItem(daga);
		teclear('p');

		expect(jugador.inventarioComp.items).toContain(daga);
	});

});

describe('las opciones: teclas (AYUDA-2, AYUDA-3)', () => {

	test('o | abre las opciones con la sección Teclas y cada comando con sus teclas', () => {
		renderizar();

		teclear('o');

		const opciones = ventana('Opciones');
		expect(within(opciones).getByRole('heading', { name: 'Teclas' })).toBeInTheDocument();
		expect(opcion(/^Recoger/)).toHaveTextContent('g');
		expect(opcion(/^Esperar/)).toHaveTextContent('Num 5 s');
	});

	test.each(['o', 'Escape'])('%s con las opciones abiertas | las cierra', (tecla) => {
		renderizar();
		teclear('o');

		teclear(tecla);

		expect(useStore.getState().ventana).toBeNull();
	});

	test('el botón Opciones de la barra | las abre, también con la partida terminada', () => {
		renderizar();
		act(() => {
			EventManager.terminarPartida();
			sincronizarSidebar();
		});

		const boton = screen.getByRole('button', { name: /^Opciones/ });
		expect(boton).toBeEnabled();
		expect(boton).toHaveTextContent('o');
		fireEvent.click(boton);

		expect(ventana('Opciones')).toBeInTheDocument();
	});

	test('Escape y ? no aparecen como reasignables', () => {
		renderizar();
		teclear('o');

		expect(opcion(/^Ayuda/)).toHaveAttribute('aria-disabled', 'true');
		expect(opcion(/^Ayuda/)).toHaveTextContent('?');
		expect(opcion(/^Salir/)).toHaveAttribute('aria-disabled', 'true');
		expect(opcion(/^Salir/)).toHaveTextContent('Esc');
	});

	test('agregar una tecla | pide que se pulse una, y la suma al comando', () => {
		renderizar();
		teclear('o');
		fireEvent.click(opcion(/^Recoger/));
		fireEvent.click(opcion(/Agregar una tecla/));

		expect(ventana('Opciones')).toHaveTextContent('Pulsa una tecla');
		teclear('p');

		expect(teclasDe('recoger')).toEqual(['g', 'p']);
		expect(ventana('Opciones')).not.toHaveTextContent('Pulsa una tecla');
		expect(opcion(/Quitar p/)).toBeInTheDocument();
	});

	test('pidiendo una tecla, Escape | cancela sin cerrar las opciones', () => {
		renderizar();
		teclear('o');
		fireEvent.click(opcion(/^Recoger/));
		fireEvent.click(opcion(/Agregar una tecla/));

		teclear('Escape');

		expect(ventana('Opciones')).not.toHaveTextContent('Pulsa una tecla');
		expect(teclasDe('recoger')).toEqual(['g']);
		expect(opcion(/Agregar una tecla/)).toBeInTheDocument();
	});

	test('pidiendo una tecla, ? | dice que es de la ayuda y sigue esperando', () => {
		renderizar();
		teclear('o');
		fireEvent.click(opcion(/^Recoger/));
		fireEvent.click(opcion(/Agregar una tecla/));

		teclear('?');

		expect(ventana('Opciones')).toHaveTextContent(/Ayuda/);
		expect(ventana('Opciones')).toHaveTextContent('Pulsa una tecla');
		expect(comandoDeTecla('?')).toBe('ayuda');
	});

	test('con el teclado: flechas, Enter y la tecla | también se reasigna', () => {
		renderizar();
		teclear('o');
		const indice = screen.getAllByRole('option').findIndex((o) => /^Recoger/.test(o.textContent));
		for (let i = 0; i < indice; i++) teclear('ArrowDown');
		teclear('Enter');
		teclear('Enter');
		teclear('p');

		expect(teclasDe('recoger')).toEqual(['g', 'p']);
	});

	test('Escape en las teclas de un comando | vuelve a la lista de comandos', () => {
		renderizar();
		teclear('o');
		fireEvent.click(opcion(/^Recoger/));

		teclear('Escape');

		expect(ventana('Opciones')).toBeInTheDocument();
		expect(opcion(/^Esperar/)).toBeInTheDocument();
	});

	test('asignar g a esperar | pide confirmación; con Sí, g espera y recoger queda sin g', () => {
		renderizar();
		agregarTecla(/^Esperar/, 'g');

		expect(screen.getByRole('alertdialog')).toHaveTextContent(/Recoger/);
		fireEvent.click(screen.getByRole('button', { name: /Sí/ }));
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
		agregarTecla(/^Esperar/, 'g');

		teclear('Escape');

		expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
		expect(comandoDeTecla('g')).toBe('recoger');
		expect(ventana('Opciones')).toBeInTheDocument();
	});

	test('con la confirmación abierta | las demás teclas no llegan a la lista', () => {
		renderizar();
		agregarTecla(/^Esperar/, 'g');

		teclear('ArrowDown');
		teclear('p');

		expect(screen.getByRole('alertdialog')).toBeInTheDocument();
		expect(teclasDe('esperar')).toEqual(['Numpad5', 's']);
	});

	test('"Restaurar las teclas por defecto" | pide confirmación y vuelve al mapa por defecto', () => {
		renderizar();
		agregarTecla(/^Esperar/, 'p');
		teclear('Escape');

		fireEvent.click(opcion(/Restaurar/));
		expect(screen.getByRole('alertdialog')).toHaveTextContent(/Restaurar/);
		fireEvent.click(screen.getByRole('button', { name: /Sí/ }));

		expect(teclasDe('esperar')).toEqual(['Numpad5', 's']);
		expect(opcion(/^Esperar/)).not.toHaveTextContent(/\bp\b/);
	});

	test('la barra de acciones | muestra la tecla nueva enseguida', () => {
		renderizar();
		agregarTecla(/^Recoger/, 'p');
		fireEvent.click(opcion(/Quitar g/));

		expect(screen.getByRole('button', { name: /^Recoger/ })).toHaveTextContent('p');
	});

});

describe('las opciones: pantalla (TAM-1)', () => {

	afterEach(() => {
		localStorage.clear();
		Opciones.cargar();
	});

	function tamaño(): HTMLElement {
		return within(ventana('Opciones')).getByText(/Tamaño del texto/);
	}

	test('o | la sección Pantalla muestra el tamaño del texto', () => {
		Opciones.cargar();
		renderizar();

		teclear('o');

		expect(within(ventana('Opciones')).getByRole('heading', { name: 'Pantalla' })).toBeInTheDocument();
		expect(tamaño()).toHaveTextContent('100%');
	});

	test('"Agrandar el texto" | lo cambia enseguida, en la raíz del documento y en la ventana', () => {
		Opciones.cargar();
		renderizar();
		teclear('o');

		fireEvent.click(screen.getByRole('button', { name: /Agrandar el texto/ }));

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
		expect(ventana('Opciones')).toBeInTheDocument();
	});

	test('en el extremo | el botón está deshabilitado con el motivo, y la tecla no hace nada', () => {
		Opciones.cambiarTamañoDelTexto(150);
		renderizar();
		teclear('o');

		const agrandar = screen.getByRole('button', { name: /Agrandar el texto/ });
		expect(agrandar).toBeDisabled();
		expect(agrandar).toHaveAttribute('title', expect.stringMatching(/más grande/));
		teclear('+');
		expect(Opciones.tamañoDelTexto()).toBe(150);
		expect(screen.getByRole('button', { name: /Achicar el texto/ })).toBeEnabled();
	});

	test('pidiendo una tecla | + se asigna al comando y no cambia el texto', () => {
		Opciones.cargar();
		renderizar();
		teclear('o');
		fireEvent.click(opcion(/^Recoger/));
		fireEvent.click(opcion(/Agregar una tecla/));

		teclear('+');

		expect(teclasDe('recoger')).toEqual(['g', '+']);
		expect(Opciones.tamañoDelTexto()).toBe(100);
	});

});
