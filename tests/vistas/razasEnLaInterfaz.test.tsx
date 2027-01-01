import { act, fireEvent, render, screen, within } from '@testing-library/react';
import React from 'react';
import { MemoryRouter, Route } from 'react-router-dom';
import Actor from '../../src/entidades/Actor';
import EntidadFactory from '../../src/entidades/EntidadFactory';
import { RegistroDeRazas } from '../../src/entidades/razas/RegistroDeRazas';
import { Stats } from '../../src/entidades/stats/stats';
import Mapa from '../../src/mapa/Mapa';
import { obtenerLocal } from '../../src/mapa/Posicion';
import Tile from '../../src/mapa/Tile';
import { useStore } from '../../src/store/store';
import { EventManager } from '../../src/utils/event-manager/eventManager';
import { Eventos } from '../../src/utils/eventos/Eventos';
import { calcularFOV } from '../../src/utils/FOV/FOV';
import { almacenEnMemoria, usarAlmacen } from '../../src/utils/partida/almacen';
import { comenzarNuevaPartida } from '../../src/utils/partida/nuevaPartida';
import RNG from '../../src/utils/RNG/RNG';
import { capturarTeclado, reiniciarTeclado } from '../../src/vistas/componentes/teclado';
import CapaDeVentanas from '../../src/vistas/gamescreen/components/CapaDeVentanas';
import PlayerViewController from '../../src/vistas/gamescreen/controllers/PlayerViewController';
import { TECLAS_POR_DEFECTO, usarTeclas } from '../../src/vistas/gamescreen/controllers/teclas';
import { describirRaza } from '../../src/vistas/gamescreen/utils/describirRaza';
import MainScreen from '../../src/vistas/menuprincipal/MainScreen';
import { conTodoIluminado } from '../luzDePrueba';

conTodoIluminado();

/** Elegir la raza y verla (spec `specs/archivo/26-razas.md`, punto 5). */

/** Resalta la opción con las flechas (pasar el mouse no resalta, y un clic la elige). */
function resaltarConFlechas(opcion: HTMLElement): void {
	for (let i = 0; i < 50 && opcion.getAttribute('aria-selected') !== 'true'; i++) {
		teclear('ArrowDown');
	}
	expect(opcion).toHaveAttribute('aria-selected', 'true');
}

function teclear(tecla: string): void {
	act(() => {
		fireEvent.keyDown(window, { key: tecla, code: '', shiftKey: tecla !== tecla.toLowerCase() });
	});
}

beforeEach(() => {
	RNG.setSemilla('razas en la interfaz');
	reiniciarTeclado();
	usarTeclas(TECLAS_POR_DEFECTO);
});

describe('lo que cambia cada raza (RAI-2)', () => {

	test('el elfo | stats, skills, necesidades y facciones, en orden', () => {
		expect(describirRaza(RegistroDeRazas.obtener('elf'))).toEqual([
			'+2 Dexterity',
			'+1 Wisdom',
			'-2 Constitution',
			'+4 Vision',
			'+1 Dark vision',
			'+2 Stealth',
			'Starts with bows 1.',
			'Gets hungry 25 % slower.',
			'Predators leave you alone unless provoked.',
		]);
	});

	test('el semielfo | nunca necesita dormir', () => {
		expect(describirRaza(RegistroDeRazas.obtener('half_elf'))).toContain('Never needs to sleep.');
	});

	test('el humano | aprende más rápido', () => {
		expect(describirRaza(RegistroDeRazas.obtener('human'))).toEqual(['+20 Learning']);
	});

	test('factores y actitudes que no usan las razas del juego | también se describen', () => {
		const raza = {
			id: 'prueba',
			nombre: 'test',
			descripcion: 'Test.',
			modificadores: [{ stat: 'aprendizaje' as const, tipo: 'multiplicador' as const, valor: 1.1 }],
			necesidades: { thirst: 1.5 },
			relaciones: { goblins: 50, animals: -50 },
		};

		expect(describirRaza(raza)).toEqual([
			'×1.1 Learning',
			'Gets thirsty 50 % faster.',
			'Goblins are your allies.',
			'Animals are hostile to you.',
		]);
	});

});

describe('elegir la raza al empezar (RAI-1; la pestaña Race de la pantalla de creación, CRI-2 de specs/archivo/28-creacion-de-personaje.md)', () => {

	beforeEach(() => {
		usarAlmacen(almacenEnMemoria());
	});

	afterEach(() => {
		usarAlmacen(null);
	});

	/** Hasta la pantalla de creación de un personaje propio, que empieza en la pestaña Race. */
	async function renderizarMenu(): Promise<void> {
		render(
			<MemoryRouter initialEntries={ ['/'] }>
				<Route path="/" exact component={ MainScreen } />
				<Route path="/game screen" render={ () => <div>pantalla de juego</div> } />
			</MemoryRouter>
		);
		await screen.findByRole('listbox', { name: 'Main menu' });
		fireEvent.click(screen.getByRole('option', { name: /New game/ }));
		fireEvent.click(screen.getByRole('option', { name: /Normal/ }));
		fireEvent.click(screen.getByRole('option', { name: /Create your own/ }));
	}

	function razas(): HTMLElement {
		return screen.getByRole('listbox', { name: 'Race' });
	}

	function ventana(): HTMLElement {
		return screen.getByRole('dialog', { name: 'Create your character' });
	}

	test('la pestaña Race | las cuatro, el humano elegido y al lado la descripción de la resaltada', async () => {
		await renderizarMenu();

		const opciones = within(razas()).getAllByRole('option');
		expect(opciones.map((opcion) => opcion.textContent)).toEqual(['a) [x] Human', 'b) [ ] Dwarf', 'c) [ ] Elf', 'd) [ ] Half-elf']);
		resaltarConFlechas(opciones[1]);
		expect(ventana()).toHaveTextContent(RegistroDeRazas.obtener('dwarf').descripcion);
	});

	test('al resaltar el elfo | muestra lo que cambia', async () => {
		await renderizarMenu();

		resaltarConFlechas(within(razas()).getByRole('option', { name: /Elf/ }));

		expect(ventana()).toHaveTextContent('+4 Vision');
		expect(ventana()).toHaveTextContent('Starts with bows 1.');
		expect(ventana()).toHaveTextContent('Gets hungry 25 % slower.');
		expect(ventana()).toHaveTextContent('Predators leave you alone unless provoked.');
	});

	test('elegir el enano con su letra y empezar | empieza una partida con un enano', async () => {
		await renderizarMenu();

		teclear('b');
		expect(within(razas()).getByRole('option', { name: /Dwarf/ })).toHaveTextContent('[x] Dwarf');
		fireEvent.click(within(ventana()).getByRole('button', { name: 'Start the game' }));

		expect(await screen.findByText('pantalla de juego')).toBeInTheDocument();
		const jugador = useStore.getState().player;
		expect(jugador.raza).toBe('dwarf');
		expect(Stats.valor(jugador, 'CON')).toBe(12);
	});

	test('Escape | vuelve a elegir un personaje', async () => {
		await renderizarMenu();

		teclear('Escape');

		expect(screen.queryByRole('listbox', { name: 'Race' })).not.toBeInTheDocument();
		expect(screen.getByRole('listbox', { name: 'Characters' })).toBeInTheDocument();
	});

	test('una partida nueva sin raza elegida | es de humano (RAC-2)', () => {
		comenzarNuevaPartida();

		expect(useStore.getState().player.raza).toBe('human');
	});

});

describe('la raza en la pantalla del personaje (RAI-3)', () => {

	function tile(x: number, y: number): Tile {
		return Mapa.obtenerTile(obtenerLocal({ x, y, z: 1 }));
	}

	function abrirPersonaje(jugador: Actor): HTMLElement {
		tile(1, 1).actor = jugador;
		useStore.getState().usarComoPlayer(jugador);
		useStore.setState({ mirada: null, accionPendiente: null, ventana: null, mensajesConsola: [], partidaTerminada: false });
		calcularFOV(jugador);
		capturarTeclado((evento) => PlayerViewController.resolverKeyDown(evento, jest.fn()), { alFondo: true });
		render(
			<MemoryRouter initialEntries={ ['/game screen'] }>
				<Route path="/game screen" component={ CapaDeVentanas } />
			</MemoryRouter>
		);
		teclear('C');
		// La raza, los traits y la reputación tienen su pestaña (MEN-3 de `specs/mejoras-menores.md`).
		fireEvent.click(screen.getByRole('tab', { name: 'Background' }));
		return screen.getByRole('dialog', { name: 'Character' });
	}

	beforeEach(() => {
		Mapa.reiniciar();
		for (let x = 0; x <= 2; x++) {
			for (let y = 0; y <= 2; y++) {
				tile(x, y).terreno = EntidadFactory.obtenerDefinicion('dirt_floor');
				tile(x, y).actor = null;
			}
		}
		EventManager.reiniciar();
		Eventos.reiniciar();
	});

	test('un semielfo | la primera línea es su raza; resaltada, la descripción y lo que cambia', () => {
		const ventana = abrirPersonaje(EntidadFactory.crearEntidad('player', { raza: 'half_elf' }));

		const opciones = within(ventana).getAllByRole('option');
		expect(opciones[0]).toHaveTextContent('Half-elf');
		expect(ventana).toHaveTextContent('Race');

		fireEvent.click(opciones[0]);

		expect(ventana).toHaveTextContent(RegistroDeRazas.obtener('half_elf').descripcion);
		expect(ventana).toHaveTextContent('Never needs to sleep.');
	});

	test('sin raza | no hay línea de raza', () => {
		const ventana = abrirPersonaje(EntidadFactory.crearEntidad('player'));

		// Sin raza ni trasfondo ni traits, lo primero es la reputación (RB-13 de `specs/archivo/reputacion-bidireccional.md`).
		expect(within(ventana).getAllByRole('option')[0]).toHaveTextContent(/Goblins/);
		expect(within(ventana).queryByText('Human')).toBeNull();
	});

});
