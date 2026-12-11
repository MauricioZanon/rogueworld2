import { soloConPan } from '../inventarioDePrueba';
import { act, fireEvent, render, screen, within } from '@testing-library/react';
import React from 'react';
import { MemoryRouter, Route } from 'react-router-dom';
import Entidad from '../../src/entidades/Entidad';
import EntidadFactory from '../../src/entidades/EntidadFactory';
import { pesoCargado } from '../../src/entidades/inventario';
import Mapa from '../../src/mapa/Mapa';
import { obtenerLocal } from '../../src/mapa/Posicion';
import Tile from '../../src/mapa/Tile';
import { useStore } from '../../src/store/store';
import { EventManager } from '../../src/utils/event-manager/eventManager';
import { calcularFOV } from '../../src/utils/FOV/FOV';
import RNG from '../../src/utils/RNG/RNG';
import { AlmacenDePartida, almacenEnMemoria, usarAlmacen } from '../../src/utils/partida/almacen';
import { capturarTeclado, reiniciarTeclado } from '../../src/vistas/componentes/teclado';
import CapaDeVentanas from '../../src/vistas/gamescreen/components/CapaDeVentanas';
import PlayerViewController from '../../src/vistas/gamescreen/controllers/PlayerViewController';
import { avanzarElJuego } from '../../src/vistas/gamescreen/utils/avanzarElJuego';
import { Stats } from '../../src/entidades/stats/stats';
import { conTodoIluminado } from '../luzDePrueba';

conTodoIluminado();

/** En `z = 1` todo es pared salvo lo que se excava. */
function tile(x: number, y: number): Tile {
	return Mapa.obtenerTile(obtenerLocal({ x, y, z: 1 }));
}

let jugador: Entidad;
let volverAlMenu: jest.Mock;

/** Como `GameScreenVC`: el controlador del jugador es el dueño del teclado de abajo, y las ventanas se dibujan encima. */
function renderizar(): void {
	capturarTeclado((evento) => PlayerViewController.resolverKeyDown(evento, volverAlMenu), { alFondo: true });
	render(
		<MemoryRouter initialEntries={ ['/game screen'] }>
			<Route path="/game screen" component={ CapaDeVentanas } />
			<Route path="/" exact render={ () => <div>menú principal</div> } />
		</MemoryRouter>
	);
}

/** Un `keydown` como lo da el navegador: el numpad se reconoce por `code` y el resto por `key`. */
function teclear(tecla: string): void {
	const numpad = /^Numpad\d$/.test(tecla);
	fireEvent.keyDown(window, { key: numpad ? tecla.slice(-1) : tecla, code: numpad ? tecla : '' });
}

function ultimoMensaje(): string | undefined {
	return useStore.getState().mensajesConsola[0]?.getMensaje().map((parte) => parte.texto).join('');
}

function ventanaInventario(): HTMLElement {
	return screen.getByRole('dialog', { name: /Inventory|Drop what\?/ });
}

beforeEach(() => {
	RNG.setSemilla('ventanas');
	Mapa.reiniciar();
	for (let x = 0; x <= 6; x++) {
		for (let y = 0; y <= 6; y++) {
			tile(x, y).terreno = EntidadFactory.obtenerDefinicion('piso_tierra');
			tile(x, y).actor = null;
		}
	}
	EventManager.reiniciar();
	jugador = soloConPan(EntidadFactory.crearEntidad('jugador'));
	tile(1, 1).actor = jugador;
	useStore.getState().usarComoPlayer(jugador);
	useStore.setState({ mirada: null, accionPendiente: null, ventana: null, mensajesConsola: [] });
	calcularFOV(jugador);
	reiniciarTeclado();
	volverAlMenu = jest.fn();
});

describe('el inventario en una ventana (VENT-5)', () => {

	test('i | abre la ventana con los items, sus letras y el peso, sin consumir el turno', () => {
		renderizar();
		const turno = jugador.aiComp.proximoTurno;

		teclear('i');

		const ventana = ventanaInventario();
		expect(within(ventana).getByRole('option', { name: /bread/ })).toHaveTextContent('a)');
		expect(ventana).toHaveTextContent(`${ Math.round(pesoCargado(jugador) * 10) / 10 } / ${ Stats.valor(jugador, 'pesoMaximo') } kg`);
		expect(within(ventana).getByText(/^Weight:/)).toHaveAttribute('title', 'Max weight 30: 3 × STR 10');
		expect(jugador.aiComp.proximoTurno).toBe(turno);
	});

	test.each(['i', 'Escape'])('%s con el inventario abierto | lo cierra y vuelve al juego', (tecla) => {
		renderizar();
		teclear('i');

		teclear(tecla);

		expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
		expect(useStore.getState().ventana).toBeNull();
		teclear('Numpad6');
		expect(jugador.posicion).toEqual(tile(2, 1).posicion);
	});

	test('el botón de cerrar | cierra el inventario', () => {
		renderizar();
		teclear('i');

		fireEvent.click(screen.getByRole('button', { name: /Close/ }));

		expect(useStore.getState().ventana).toBeNull();
	});

	test('con el inventario abierto | el numpad no mueve al jugador', () => {
		renderizar();
		teclear('i');

		teclear('Numpad6');

		expect(jugador.posicion).toEqual(tile(1, 1).posicion);
	});

	test('con el inventario abierto | avanzar el juego no hace actuar a nadie aunque el jugador tenga un camino', () => {
		renderizar();
		PlayerViewController.resolverClick(tile(4, 1));
		const primerPaso = jugador.movimientoComp.path[0];
		teclear('i');

		avanzarElJuego();

		expect(jugador.posicion).toEqual(tile(1, 1).posicion);

		teclear('Escape');
		avanzarElJuego();

		expect(jugador.posicion).toEqual(primerPaso.posicion);
	});

	test('dos items: un clic en el segundo y después en Soltar | lo deja en el tile, consume el turno y cierra', () => {
		const daga = EntidadFactory.crearItem('daga_oxidada');
		jugador.inventarioComp.items.push(daga);
		renderizar();
		const turno = jugador.aiComp.proximoTurno;
		teclear('i');

		fireEvent.click(screen.getByRole('option', { name: /rusty dagger/i }));
		fireEvent.click(screen.getByRole('option', { name: /Drop/ }));

		expect(tile(1, 1).itemDeArriba).toBe(daga);
		expect(jugador.inventarioComp.items).not.toContain(daga);
		expect(jugador.aiComp.proximoTurno).toBeGreaterThan(turno);
		expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
	});

	test('elegir un item con el teclado | muestra sus acciones con la tecla, y d lo suelta', () => {
		const pan = jugador.inventarioComp.items[0];
		renderizar();
		teclear('i');

		teclear('Enter');

		expect(screen.getByRole('option', { name: /Drop/ })).toHaveTextContent('(d)');

		teclear('d');

		expect(tile(1, 1).itemDeArriba).toBe(pan);
	});

	test('d con el inventario abierto y ningún item elegido | pasa a soltar', () => {
		renderizar();
		teclear('i');

		teclear('d');

		expect(screen.getByRole('dialog', { name: 'Drop what?' })).toBeInTheDocument();
	});

	test('d y la letra de un item | lo suelta en el tile del jugador, consume el turno y cierra el inventario', () => {
		const pan = jugador.inventarioComp.items[0];
		renderizar();
		const turno = jugador.aiComp.proximoTurno;

		teclear('d');
		expect(screen.getByRole('dialog', { name: 'Drop what?' })).toBeInTheDocument();
		teclear('a');

		expect(tile(1, 1).itemDeArriba).toBe(pan);
		expect(jugador.inventarioComp.items).toEqual([]);
		expect(jugador.aiComp.proximoTurno).toBeGreaterThan(turno);
		expect(useStore.getState().ventana).toBeNull();
	});

	test('d y una letra sin item | no suelta nada y sigue esperando', () => {
		renderizar();
		teclear('d');

		teclear('z');

		expect(jugador.inventarioComp.items).toHaveLength(1);
		expect(screen.getByRole('dialog', { name: 'Drop what?' })).toBeInTheDocument();
	});

	test('d y Escape | cancela sin soltar nada', () => {
		renderizar();
		teclear('d');

		teclear('Escape');

		expect(useStore.getState().ventana).toBeNull();
		expect(jugador.inventarioComp.items).toHaveLength(1);
	});

	test('d sin nada en el inventario | lo avisa en la consola y no abre el inventario', () => {
		jugador.inventarioComp.items.length = 0;
		renderizar();

		teclear('d');

		expect(useStore.getState().ventana).toBeNull();
		expect(ultimoMensaje()).toBe('You aren\'t carrying anything.');
	});

	test('el inventario vacío | lo dice', () => {
		jugador.inventarioComp.items.length = 0;
		renderizar();

		teclear('i');

		expect(ventanaInventario()).toHaveTextContent('You aren\'t carrying anything.');
	});

	test('las letras de los items | no usan las teclas de la ventana (i, d)', () => {
		for (let i = 0; i < 9; i++) {
			jugador.inventarioComp.items.push(EntidadFactory.crearItem('hueso'));
		}
		renderizar();

		teclear('i');

		const letras = screen.getAllByRole('option').map((opcion) => /^(\w)\)/.exec(opcion.textContent)?.[1]);
		expect(letras).not.toContain('d');
		expect(letras).not.toContain('i');
		expect(letras.slice(0, 4)).toEqual(['a', 'b', 'c', 'e']);
	});

});

describe('guardar y volver al menú (VENT-6, PART-4)', () => {

	let almacen: AlmacenDePartida;

	beforeEach(() => {
		almacen = almacenEnMemoria();
		usarAlmacen(almacen);
	});

	afterEach(() => {
		usarAlmacen(null);
	});

	test('Escape en el juego | pregunta, sin consumir el turno', () => {
		renderizar();
		const turno = jugador.aiComp.proximoTurno;

		teclear('Escape');

		expect(screen.getByRole('alertdialog')).toHaveTextContent('Save the game and go back to the menu?');
		expect(jugador.aiComp.proximoTurno).toBe(turno);
	});

	test('No | vuelve al juego sin cambios', () => {
		renderizar();
		teclear('Escape');

		fireEvent.click(screen.getByRole('button', { name: /No/ }));

		expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
		expect(useStore.getState().ventana).toBeNull();
		expect(screen.queryByText('menú principal')).not.toBeInTheDocument();
		teclear('Numpad6');
		expect(jugador.posicion).toEqual(tile(2, 1).posicion);
	});

	test('Escape con la pregunta abierta | es No', () => {
		renderizar();
		teclear('Escape');

		teclear('Escape');

		expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
		expect(screen.queryByText('menú principal')).not.toBeInTheDocument();
	});

	test('No | no guarda', async () => {
		renderizar();
		teclear('Escape');

		fireEvent.click(screen.getByRole('button', { name: /No/ }));

		expect(await almacen.leer()).toBeNull();
	});

	test('Sí | guarda la partida y vuelve al menú principal', async () => {
		renderizar();
		teclear('Escape');

		fireEvent.click(screen.getByRole('button', { name: /Yes/ }));

		expect(await screen.findByText('menú principal')).toBeInTheDocument();
		expect(useStore.getState().ventana).toBeNull();
		const guardada = JSON.parse(await almacen.leer());
		expect(guardada.actores.find((actor: { definicion: string }) => actor.definicion === 'jugador').posicion).toEqual(jugador.posicion);
	});

	test('con la partida terminada | Escape vuelve al menú sin preguntar', () => {
		renderizar();
		act(() => EventManager.terminarPartida());

		teclear('Escape');

		expect(volverAlMenu).toHaveBeenCalledTimes(1);
		expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
	});

	test('en el modo mirar | Escape sale del modo y no pregunta', () => {
		renderizar();
		teclear('x');

		teclear('Escape');

		expect(useStore.getState().mirada).toBeNull();
		expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
	});

});
