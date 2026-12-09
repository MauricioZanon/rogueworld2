import { act, fireEvent, render, screen } from '@testing-library/react';
import React from 'react';
import Entidad from '../../src/entidades/Entidad';
import EntidadFactory from '../../src/entidades/EntidadFactory';
import Mapa from '../../src/mapa/Mapa';
import { obtenerLocal } from '../../src/mapa/Posicion';
import Tile from '../../src/mapa/Tile';
import { useStore } from '../../src/store/store';
import { EventManager } from '../../src/utils/event-manager/eventManager';
import { calcularFOV } from '../../src/utils/FOV/FOV';
import RNG from '../../src/utils/RNG/RNG';
import { reiniciarTeclado } from '../../src/vistas/componentes/teclado';
import BarraDeAcciones from '../../src/vistas/gamescreen/components/BarraDeAcciones';
import { COMANDOS_DE_LA_BARRA } from '../../src/vistas/gamescreen/controllers/barraDeAcciones';
import { TECLAS_POR_DEFECTO, usarTeclas } from '../../src/vistas/gamescreen/controllers/teclas';
import { sincronizarSidebar } from '../../src/vistas/gamescreen/utils/sincronizarSidebar';

/** En el subsuelo todo es pared salvo lo que se excava. Por defecto en `z = 2`, para poder subir a `z = 1`. */
function tile(x: number, y: number, z = 2): Tile {
	return Mapa.obtenerTile(obtenerLocal({ x, y, z }));
}

let jugador: Entidad;

function boton(nombre: string): HTMLButtonElement {
	return screen.getByRole('button', { name: new RegExp(`^${ nombre }`) });
}

/** Como el game loop: copia al store lo que muestra la barra y deja que React lo dibuje. */
function sincronizar(): void {
	act(() => sincronizarSidebar());
}

beforeEach(() => {
	RNG.setSemilla('barra');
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

describe('la barra de acciones (PANT-3)', () => {

	test('tiene un botón por comando común, con su nombre y su tecla', () => {
		render(<BarraDeAcciones />);

		expect(screen.getAllByRole('button')).toHaveLength(COMANDOS_DE_LA_BARRA.length);
		expect(boton('Pick up')).toHaveTextContent('Pick up');
		expect(boton('Pick up')).toHaveTextContent('g');
		expect(boton('Wait')).toHaveTextContent('Num 5');
	});

	test('al cambiar la tecla en el mapa de teclas | muestra la nueva', () => {
		const { rerender } = render(<BarraDeAcciones />);

		usarTeclas({ ...TECLAS_POR_DEFECTO, recoger: ['p'] });
		rerender(<BarraDeAcciones />);

		expect(boton('Pick up')).toHaveTextContent('p');
		expect(boton('Pick up')).not.toHaveTextContent(/\bg\b/);
	});

	test('sin items en el tile del jugador | "Pick up" está deshabilitado y su title dice el motivo (PANT-4, PANT-5)', () => {
		render(<BarraDeAcciones />);
		sincronizar();

		expect(boton('Pick up')).toBeDisabled();
		expect(boton('Pick up')).toHaveAttribute('title', 'There\'s nothing to pick up here.');
	});

	test('con un item | un clic lo recoge', () => {
		const daga = EntidadFactory.crearItem('daga_oxidada');
		tile(1, 1).agregarItem(daga);
		render(<BarraDeAcciones />);
		sincronizar();

		expect(boton('Pick up')).toBeEnabled();
		fireEvent.click(boton('Pick up'));

		expect(jugador.inventarioComp.items).toContain(daga);
	});

	test('un clic en "Subir" sobre una escalera de subida | sube al jugador', () => {
		tile(1, 1).feature = EntidadFactory.obtenerDefinicion('escalera_subida');
		tile(1, 1, 1).terreno = EntidadFactory.obtenerDefinicion('piso_tierra');
		render(<BarraDeAcciones />);
		sincronizar();

		fireEvent.click(boton('Go up'));

		expect(jugador.posicion.cz).toBe(1);
	});

	test('sin escalera | "Subir" y "Bajar" están deshabilitados con el motivo', () => {
		render(<BarraDeAcciones />);
		sincronizar();

		expect(boton('Go up')).toHaveAttribute('title', 'There are no stairs going up here.');
		expect(boton('Go down')).toHaveAttribute('title', 'There are no stairs going down here.');
	});

	test('sin una puerta abierta al lado | "Cerrar" está deshabilitado con el motivo', () => {
		render(<BarraDeAcciones />);
		sincronizar();

		expect(boton('Close')).toBeDisabled();
		expect(boton('Close')).toHaveAttribute('title', 'There\'s no open door next to you.');
	});

	test('con una puerta abierta al lado | un clic en "Cerrar" la cierra', () => {
		tile(2, 1).terreno = EntidadFactory.obtenerDefinicion('puerta_abierta');
		calcularFOV(jugador);
		render(<BarraDeAcciones />);
		sincronizar();

		fireEvent.click(boton('Close'));

		expect(tile(2, 1).terreno.id).toBe('puerta_cerrada');
	});

	test('un clic en "Esperar" | consume el turno', () => {
		const turno = jugador.aiComp.proximoTurno;
		render(<BarraDeAcciones />);
		sincronizar();

		fireEvent.click(boton('Wait'));

		expect(jugador.aiComp.proximoTurno).toBeGreaterThan(turno);
	});

	test('con la partida terminada | "Esperar" está deshabilitado y "Ayuda" no (PANT-4)', () => {
		render(<BarraDeAcciones />);
		EventManager.terminarPartida();
		sincronizar();

		expect(boton('Wait')).toBeDisabled();
		expect(boton('Wait')).toHaveAttribute('title', 'The game is over.');
		expect(boton('Inventory')).toBeDisabled();
		expect(boton('Help')).toBeEnabled();
	});

	test('con una ventana abierta | los botones están deshabilitados: el juego está en pausa', () => {
		render(<BarraDeAcciones />);
		sincronizar();

		act(() => useStore.getState().setVentana({ tipo: 'abandonar' }));

		expect(boton('Wait')).toBeDisabled();
		expect(boton('Help')).toBeDisabled();
		act(() => useStore.getState().setVentana(null));
		expect(boton('Wait')).toBeEnabled();
	});

	test('"Inventory" | abre la ventana del inventario', () => {
		render(<BarraDeAcciones />);
		sincronizar();

		fireEvent.click(boton('Inventory'));

		expect(useStore.getState().ventana?.tipo).toBe('inventario');
	});

	test('"Mirar" | entra en el modo mirar y, otra vez, sale (como la tecla)', () => {
		render(<BarraDeAcciones />);
		sincronizar();

		fireEvent.click(boton('Look'));
		expect(useStore.getState().mirada?.posicion).toEqual(jugador.posicion);

		fireEvent.click(boton('Look'));
		expect(useStore.getState().mirada).toBeNull();
	});

	test('en el modo mirar, "Esperar" | sale del modo y espera', () => {
		const turno = jugador.aiComp.proximoTurno;
		render(<BarraDeAcciones />);
		sincronizar();
		fireEvent.click(boton('Look'));

		fireEvent.click(boton('Wait'));

		expect(useStore.getState().mirada).toBeNull();
		expect(jugador.aiComp.proximoTurno).toBeGreaterThan(turno);
	});

});
