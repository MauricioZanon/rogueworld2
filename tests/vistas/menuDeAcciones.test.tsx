import { act, fireEvent, render, screen } from '@testing-library/react';
import React from 'react';
import { MemoryRouter } from 'react-router-dom';
import Entidad from '../../src/entidades/Entidad';
import EntidadFactory from '../../src/entidades/EntidadFactory';
import Mapa from '../../src/mapa/Mapa';
import { obtenerLocal } from '../../src/mapa/Posicion';
import Tile from '../../src/mapa/Tile';
import { useStore } from '../../src/store/store';
import { EventManager } from '../../src/utils/event-manager/eventManager';
import { calcularFOV } from '../../src/utils/FOV/FOV';
import RNG from '../../src/utils/RNG/RNG';
import { capturarTeclado, reiniciarTeclado } from '../../src/vistas/componentes/teclado';
import CapaDeVentanas from '../../src/vistas/gamescreen/components/CapaDeVentanas';
import { COMANDOS_DEL_MENU } from '../../src/vistas/gamescreen/controllers/menuDeAcciones';
import PlayerViewController from '../../src/vistas/gamescreen/controllers/PlayerViewController';
import { TECLAS_POR_DEFECTO, usarTeclas } from '../../src/vistas/gamescreen/controllers/teclas';

/** En el subsuelo todo es pared salvo lo que se excava. Por defecto en `z = 2`, para poder subir a `z = 1`. */
function tile(x: number, y: number, z = 2): Tile {
	return Mapa.obtenerTile(obtenerLocal({ x, y, z }));
}

let jugador: Entidad;

function renderizar(): void {
	capturarTeclado((evento) => PlayerViewController.resolverKeyDown(evento), { alFondo: true });
	render(
		<MemoryRouter>
			<CapaDeVentanas />
		</MemoryRouter>
	);
}

function teclear(tecla: string): void {
	act(() => {
		fireEvent.keyDown(window, { key: tecla, code: '' });
	});
}

function abrirElMenu(): void {
	teclear(' ');
}

function opcion(nombre: string): HTMLElement {
	return screen.getByRole('option', { name: new RegExp(`^${ nombre }`) });
}

beforeEach(() => {
	RNG.setSemilla('menu');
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
	usarTeclas(TECLAS_POR_DEFECTO);
});

afterAll(() => usarTeclas(TECLAS_POR_DEFECTO));

describe('el menú de acciones (PANT-3)', () => {

	test('la barra espaciadora lo abre y lo cierra; cerrado, no se ve nada', () => {
		renderizar();
		expect(screen.queryByRole('button')).toBeNull();
		expect(screen.queryByRole('option')).toBeNull();

		abrirElMenu();
		expect(useStore.getState().ventana).toEqual({ tipo: 'acciones' });

		teclear(' ');
		expect(useStore.getState().ventana).toBeNull();
	});

	test('tiene una opción por comando común, con su nombre y su tecla', () => {
		renderizar();
		abrirElMenu();

		expect(screen.getAllByRole('option')).toHaveLength(COMANDOS_DEL_MENU.length);
		expect(opcion('Pick up')).toHaveTextContent('(g)');
		expect(opcion('Wait')).toHaveTextContent('(Num 5)');
	});

	test('las que se pueden usar van primero; las otras, deshabilitadas con el motivo (PANT-4, PANT-5)', () => {
		renderizar();
		abrirElMenu();

		const deshabilitadas = screen.getAllByRole('option').map((o) => o.getAttribute('aria-disabled') === 'true');
		expect(deshabilitadas).toEqual([...deshabilitadas].sort((a, b) => Number(a) - Number(b)));
		expect(opcion('Pick up')).toHaveAttribute('aria-disabled', 'true');
		expect(opcion('Pick up')).toHaveTextContent('There\'s nothing to pick up here.');
		expect(opcion('Wait')).not.toHaveAttribute('aria-disabled');
	});

	test('con un item | un clic en "Pick up" cierra el menú y lo recoge', () => {
		const daga = EntidadFactory.crearItem('daga_oxidada');
		tile(1, 1).agregarItem(daga);
		renderizar();
		abrirElMenu();

		fireEvent.click(opcion('Pick up'));

		expect(useStore.getState().ventana).toBeNull();
		expect(jugador.inventarioComp.items).toContain(daga);
	});

	test('con el menú abierto, la tecla de un comando lo hace', () => {
		renderizar();
		abrirElMenu();

		teclear('i');

		expect(useStore.getState().ventana?.tipo).toBe('inventario');
	});

	test('con la partida terminada | "Wait" está deshabilitado y "Help" no', () => {
		renderizar();
		EventManager.terminarPartida();
		abrirElMenu();

		expect(opcion('Wait')).toHaveTextContent('The game is over.');
		expect(opcion('Help')).not.toHaveAttribute('aria-disabled');
	});

});
