import { act, fireEvent, render, screen, within } from '@testing-library/react';
import React from 'react';
import { MemoryRouter, Route } from 'react-router-dom';
import Actor from '../../src/entidades/Actor';
import EntidadFactory from '../../src/entidades/EntidadFactory';
import { RegistroDeRazas } from '../../src/entidades/razas/RegistroDeRazas';
import { RegistroDeTraits } from '../../src/entidades/traits/RegistroDeTraits';
import Mapa from '../../src/mapa/Mapa';
import { obtenerLocal } from '../../src/mapa/Posicion';
import Tile from '../../src/mapa/Tile';
import { useStore } from '../../src/store/store';
import { EventManager } from '../../src/utils/event-manager/eventManager';
import { Eventos } from '../../src/utils/eventos/Eventos';
import { calcularFOV } from '../../src/utils/FOV/FOV';
import { almacenEnMemoria, usarAlmacen } from '../../src/utils/partida/almacen';
import RNG from '../../src/utils/RNG/RNG';
import { capturarTeclado, reiniciarTeclado } from '../../src/vistas/componentes/teclado';
import CapaDeVentanas from '../../src/vistas/gamescreen/components/CapaDeVentanas';
import PlayerViewController from '../../src/vistas/gamescreen/controllers/PlayerViewController';
import { TECLAS_POR_DEFECTO, usarTeclas } from '../../src/vistas/gamescreen/controllers/teclas';
import { vistaDelPersonaje } from '../../src/vistas/gamescreen/utils/describirPersonaje';
import { describirRaza } from '../../src/vistas/gamescreen/utils/describirRaza';
import { describirTrait, restriccionesDelTrait } from '../../src/vistas/gamescreen/utils/describirTrait';
import MainScreen from '../../src/vistas/menuprincipal/MainScreen';
import { conTodoIluminado } from '../luzDePrueba';

conTodoIluminado();

/** Elegir los traits y verlos (spec `specs/archivo/27-traits.md`, punto 5). */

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
	RNG.setSemilla('traits en la interfaz');
	reiniciarTeclado();
	usarTeclas(TECLAS_POR_DEFECTO);
});

describe('lo que cambia cada trait (TRI-2)', () => {

	test('stats, necesidades y flags | una línea por cosa', () => {
		expect(describirTrait(RegistroDeTraits.obtener('hawk_eye'))).toEqual(['+4 Vision']);
		expect(describirTrait(RegistroDeTraits.obtener('heavy_sleeper'))).toEqual(['×0.5 Alertness']);
		expect(describirTrait(RegistroDeTraits.obtener('fast_metabolism'))).toEqual(['Gets hungry 50 % faster.', 'Gets thirsty 25 % faster.']);
		expect(describirTrait(RegistroDeTraits.obtener('illiterate'))).toEqual(['Can\'t read: only learns from drawings.']);
	});

	test('las restricciones | las exclusiones en los dos sentidos y las razas', () => {
		expect(restriccionesDelTrait(RegistroDeTraits.obtener('light_sleeper'))).toEqual(['Can\'t go with heavy sleeper.', 'Not available to the half-elf race.']);
		expect(restriccionesDelTrait(RegistroDeTraits.obtener('heavy_sleeper'))).toEqual(['Can\'t go with light sleeper.', 'Not available to the half-elf race.']);
		expect(restriccionesDelTrait(RegistroDeTraits.obtener('forge_blooded'))).toEqual(['Only available to the dwarf race.']);
		expect(restriccionesDelTrait(RegistroDeTraits.obtener('forager'))).toEqual([]);
	});

	test('la raza | nombra sus traits innatos después de los stats', () => {
		const lineas = describirRaza(RegistroDeRazas.obtener('dwarf'));

		expect(lineas).toContain('Innate: dark sight.');
		expect(lineas).not.toContain('+4 Dark vision');
		expect(lineas.indexOf('Innate: dark sight.')).toBe(lineas.indexOf('-5 Vision') + 1);
	});

});

describe('elegir los traits al empezar (TRI-1; la pestaña Traits de la pantalla de creación, CRI-2 de specs/archivo/28-creacion-de-personaje.md)', () => {

	beforeEach(() => {
		usarAlmacen(almacenEnMemoria());
	});

	afterEach(() => {
		usarAlmacen(null);
	});

	/** Hasta la pestaña Traits de la pantalla de creación de un personaje propio, de esa raza. */
	async function renderizarMenu(raza = /Human/): Promise<void> {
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
		fireEvent.click(within(screen.getByRole('listbox', { name: 'Race' })).getByRole('option', { name: raza }));
		fireEvent.click(screen.getByRole('tab', { name: 'Traits' }));
	}

	function traits(): HTMLElement {
		return screen.getByRole('listbox', { name: 'Traits' });
	}

	function opcion(nombre: RegExp): HTMLElement {
		return within(traits()).getByRole('option', { name: nombre });
	}

	function ventana(): HTMLElement {
		return screen.getByRole('dialog', { name: 'Create your character' });
	}

	test('la pestaña Traits | los traits agrupados, con su costo, y los puntos', async () => {
		await renderizarMenu();

		expect(ventana()).toHaveTextContent('Points left: 6');
		const opciones = within(traits()).getAllByRole('option');
		expect(opciones[0]).toHaveTextContent('a) [ ] Robust (costs 2)');
		expect(opcion(/Frail/)).toHaveTextContent('[ ] Frail (gives 2)');
		expect(ventana()).toHaveTextContent('Advantages');
		expect(ventana()).toHaveTextContent('Drawbacks');
	});

	test('elegir ojo de halcón | lo marca, gasta un punto y deshabilita miope; otra vez, lo quita', async () => {
		await renderizarMenu();

		fireEvent.click(opcion(/Hawk eye/));

		expect(opcion(/Hawk eye/)).toHaveTextContent('[x] Hawk eye');
		expect(ventana()).toHaveTextContent('Points left: 5');
		expect(opcion(/Near-sighted/)).toHaveAttribute('aria-disabled', 'true');
		expect(opcion(/Near-sighted/)).toHaveAttribute('title', 'It can\'t go with hawk eye.');

		fireEvent.click(opcion(/Hawk eye/));

		expect(opcion(/Hawk eye/)).toHaveTextContent('[ ] Hawk eye');
		expect(ventana()).toHaveTextContent('Points left: 6');
		expect(opcion(/Near-sighted/)).not.toHaveAttribute('aria-disabled');
	});

	test('al resaltar un trait | su descripción, lo que cambia y sus restricciones', async () => {
		await renderizarMenu();

		resaltarConFlechas(opcion(/Hawk eye/));

		expect(ventana()).toHaveTextContent(RegistroDeTraits.obtener('hawk_eye').descripcion);
		expect(ventana()).toHaveTextContent('+4 Vision');
		expect(ventana()).toHaveTextContent('Can\'t go with near-sighted.');
	});

	test('con la letra y empezar | una partida con esos traits', async () => {
		await renderizarMenu();

		teclear('b');
		fireEvent.click(within(ventana()).getByRole('button', { name: 'Start the game' }));

		expect(await screen.findByText('pantalla de juego')).toBeInTheDocument();
		expect(useStore.getState().player.traits).toEqual(['hawk_eye']);
	});

	test('un enano | la visión en la oscuridad está marcada como innata y deshabilitada', async () => {
		await renderizarMenu(/Dwarf/);

		expect(opcion(/Dark sight/)).toHaveTextContent('[x] Dark sight (innate)');
		expect(opcion(/Dark sight/)).toHaveAttribute('aria-disabled', 'true');
		expect(opcion(/Forge-blooded/)).not.toHaveAttribute('aria-disabled');
	});

	test('Escape | vuelve a elegir un personaje', async () => {
		await renderizarMenu();

		teclear('Escape');

		expect(screen.queryByRole('listbox', { name: 'Traits' })).not.toBeInTheDocument();
		expect(screen.getByRole('listbox', { name: 'Characters' })).toBeInTheDocument();
	});

});

describe('los traits en la pantalla del personaje (TRI-3)', () => {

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

	test('un miope | el grupo Traits, después de la raza; resaltado, lo que cambia', () => {
		const ventana = abrirPersonaje(EntidadFactory.crearEntidad('player', { raza: 'human', traits: ['near_sighted'] }));

		const opciones = within(ventana).getAllByRole('option');
		expect(opciones[0]).toHaveTextContent('Human');
		expect(opciones[1]).toHaveTextContent('Near-sighted');
		expect(ventana).toHaveTextContent('Traits');

		fireEvent.click(opciones[1]);

		expect(ventana).toHaveTextContent(RegistroDeTraits.obtener('near_sighted').descripcion);
		expect(ventana).toHaveTextContent('-6 Vision');
	});

	test('un enano | su trait innato, marcado', () => {
		const lineas = vistaDelPersonaje(EntidadFactory.crearEntidad('player', { raza: 'dwarf' }));

		expect(lineas.find(({ grupo }) => grupo === 'Traits')).toMatchObject({ texto: 'Dark sight (innate)' });
	});

	test('sin traits | no hay grupo Traits', () => {
		const lineas = vistaDelPersonaje(EntidadFactory.crearEntidad('player', { raza: 'human' }));

		expect(lineas.some(({ grupo }) => grupo === 'Traits')).toBe(false);
	});

	test('alerta | en Other, con su descripción; la WIS dice que la da', () => {
		const lineas = vistaDelPersonaje(EntidadFactory.crearEntidad('player'));

		expect(lineas.find(({ id }) => id === 'alerta')).toMatchObject({ grupo: 'Other', texto: 'Alertness 10' });
		expect(lineas.find(({ id }) => id === 'WIS').detalle[0]).toMatch(/alertness/);
	});

});
