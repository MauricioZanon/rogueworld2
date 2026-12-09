import { act, fireEvent, render, screen, within } from '@testing-library/react';
import React from 'react';
import { MemoryRouter, Route } from 'react-router-dom';
import Acciones from '../../src/entidades/acciones/Acciones';
import { ESTE } from '../../src/mapa/Direcciones';
import { useStore } from '../../src/store/store';
import { EventManager } from '../../src/utils/event-manager/eventManager';
import { AlmacenDePartida, almacenEnMemoria, usarAlmacen } from '../../src/utils/partida/almacen';
import { comenzarNuevaPartida } from '../../src/utils/partida/nuevaPartida';
import { Partida } from '../../src/utils/partida/Partida';
import RNG from '../../src/utils/RNG/RNG';
import { reiniciarTeclado } from '../../src/vistas/componentes/teclado';
import MainScreen from '../../src/vistas/menuprincipal/MainScreen';

let almacen: AlmacenDePartida;

async function renderizar(): Promise<void> {
	render(
		<MemoryRouter initialEntries={ ['/'] }>
			<Route path="/" exact component={ MainScreen } />
			<Route path="/game screen" render={ () => <div>pantalla de juego</div> } />
		</MemoryRouter>
	);
	// El menú lee la partida guardada al montarse.
	await screen.findByRole('listbox', { name: 'Menú principal' });
}

function opciones(): string[] {
	return within(screen.getByRole('listbox', { name: 'Menú principal' })).getAllByRole('option').map((opcion) => opcion.textContent);
}

/** Una partida guardada con el jugador un paso al este de donde empezó. */
async function guardarUnaPartida(): Promise<void> {
	await Partida.empezarNueva('normal');
	EventManager.accionDelJugador((j) => Acciones.bump(j, ESTE));
	await Partida.guardar();
}

beforeEach(() => {
	almacen = almacenEnMemoria();
	usarAlmacen(almacen);
	RNG.setSemilla('menú');
	reiniciarTeclado();
});

afterEach(() => {
	usarAlmacen(null);
});

describe('el menú principal (PART-1)', () => {

	test('sin partida guardada | Nueva partida y Salir', async () => {
		await renderizar();

		expect(opciones()).toEqual(['n) Nueva partida', 's) Salir']);
	});

	test('con una partida guardada | Continuar es la primera', async () => {
		await guardarUnaPartida();

		await renderizar();

		expect(opciones()).toEqual(['c) Continuar', 'n) Nueva partida', 's) Salir']);
	});

	test('con una partida guardada que no sirve | Continuar está deshabilitada con el motivo', async () => {
		await almacen.escribir('{"version": 999}');

		await renderizar();

		const continuar = screen.getByRole('option', { name: /Continuar/ });
		expect(continuar).toHaveAttribute('aria-disabled', 'true');
		expect(continuar).toHaveTextContent(/versión/);
	});

});

describe('continuar (PART-3)', () => {

	test('Continuar | carga la partida y abre la pantalla de juego, con el jugador donde estaba', async () => {
		await guardarUnaPartida();
		const posicion = { ...useStore.getState().player.posicion };
		comenzarNuevaPartida();
		await renderizar();

		fireEvent.click(screen.getByRole('option', { name: /Continuar/ }));

		expect(await screen.findByText('pantalla de juego')).toBeInTheDocument();
		expect(useStore.getState().player.posicion).toEqual(posicion);
	});

	test('Continuar con una partida que falla al cargar | el menú dice por qué y la deshabilita', async () => {
		await guardarUnaPartida();
		const datos = JSON.parse(await almacen.leer());
		datos.actores[0].definicion = 'dragon_inexistente';
		await almacen.escribir(JSON.stringify(datos));
		await renderizar();

		fireEvent.click(screen.getByRole('option', { name: /Continuar/ }));

		expect(await screen.findByRole('alert')).toHaveTextContent(/dragon_inexistente/);
		expect(screen.getByRole('option', { name: /Continuar/ })).toHaveAttribute('aria-disabled', 'true');
		expect(screen.queryByText('pantalla de juego')).not.toBeInTheDocument();
	});

});

describe('nueva partida (PART-2)', () => {

	test('sin partida guardada | pregunta el modo, con su explicación', async () => {
		await renderizar();

		fireEvent.click(screen.getByRole('option', { name: /Nueva partida/ }));

		const ventana = screen.getByRole('dialog', { name: 'Nueva partida' });
		expect(within(ventana).getByRole('option', { name: /Normal/ })).toHaveTextContent(/si mueres, la partida se borra/);
		expect(within(ventana).getByRole('option', { name: /Explorador/ })).toHaveTextContent(/si mueres, puedes volver al último guardado/);
	});

	test('elegir el explorador | empieza una partida en ese modo, la guarda y abre la pantalla de juego', async () => {
		await renderizar();
		fireEvent.click(screen.getByRole('option', { name: /Nueva partida/ }));

		fireEvent.click(screen.getByRole('option', { name: /Explorador/ }));

		expect(await screen.findByText('pantalla de juego')).toBeInTheDocument();
		expect(useStore.getState().modoDePartida).toBe('explorador');
		expect(JSON.parse(await almacen.leer()).modo).toBe('explorador');
	});

	test('con el teclado | n abre los modos, Escape vuelve al menú', async () => {
		await renderizar();

		act(() => {
			fireEvent.keyDown(window, { key: 'n' });
		});
		expect(screen.getByRole('dialog', { name: 'Nueva partida' })).toBeInTheDocument();
		act(() => {
			fireEvent.keyDown(window, { key: 'Escape' });
		});

		expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
		expect(opciones()).toEqual(['n) Nueva partida', 's) Salir']);
	});

	test('con una partida guardada | primero confirma el reemplazo; No vuelve al menú', async () => {
		await guardarUnaPartida();
		await renderizar();

		fireEvent.click(screen.getByRole('option', { name: /Nueva partida/ }));
		expect(screen.getByRole('alertdialog')).toHaveTextContent(/reemplaza/);
		fireEvent.click(screen.getByRole('button', { name: /No/ }));

		expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
		expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
	});

	test('con una partida guardada | Sí pregunta el modo', async () => {
		await guardarUnaPartida();
		await renderizar();

		fireEvent.click(screen.getByRole('option', { name: /Nueva partida/ }));
		fireEvent.click(screen.getByRole('button', { name: /Sí/ }));

		expect(screen.getByRole('dialog', { name: 'Nueva partida' })).toBeInTheDocument();
	});

});

describe('salir', () => {

	afterEach(() => {
		delete window.rogueworld;
	});

	test('Salir | cierra la app', async () => {
		const salir = jest.fn();
		window.rogueworld = { partida: almacen, salir };
		await renderizar();

		fireEvent.click(screen.getByRole('option', { name: /Salir/ }));

		expect(salir).toHaveBeenCalled();
	});

});
