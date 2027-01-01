import { act, fireEvent, render, screen, within } from '@testing-library/react';
import React from 'react';
import { MemoryRouter, Route } from 'react-router-dom';
import EntidadFactory from '../../src/entidades/EntidadFactory';
import { RegistroDeRazas } from '../../src/entidades/razas/RegistroDeRazas';
import { RegistroDeTrasfondos } from '../../src/entidades/trasfondos/RegistroDeTrasfondos';
import { useStore } from '../../src/store/store';
import { EventManager } from '../../src/utils/event-manager/eventManager';
import { almacenEnMemoria, usarAlmacen } from '../../src/utils/partida/almacen';
import { comenzarNuevaPartida } from '../../src/utils/partida/nuevaPartida';
import RNG from '../../src/utils/RNG/RNG';
import { reiniciarTeclado } from '../../src/vistas/componentes/teclado';
import SideBarVC from '../../src/vistas/gamescreen/components/SideBarVC';
import { TECLAS_POR_DEFECTO, usarTeclas } from '../../src/vistas/gamescreen/controllers/teclas';
import { vistaDelPersonaje } from '../../src/vistas/gamescreen/utils/describirPersonaje';
import { describirTrasfondo } from '../../src/vistas/gamescreen/utils/describirTrasfondo';
import { sincronizarSidebar } from '../../src/vistas/gamescreen/utils/sincronizarSidebar';
import { resumenDelPersonaje } from '../../src/vistas/menuprincipal/controlCreacion';
import MainScreen from '../../src/vistas/menuprincipal/MainScreen';
import { conTodoIluminado } from '../luzDePrueba';

conTodoIluminado();

/** La pantalla de creación y el personaje en el juego (spec `specs/archivo/28-creacion-de-personaje.md`, punto 5). */

function teclear(tecla: string): void {
	act(() => {
		fireEvent.keyDown(window, { key: tecla, code: '', shiftKey: tecla.length === 1 && tecla !== tecla.toLowerCase() });
	});
}

beforeEach(() => {
	RNG.setSemilla('creación en la interfaz');
	reiniciarTeclado();
	usarTeclas(TECLAS_POR_DEFECTO);
});

describe('lo que da cada trasfondo (CRI-3)', () => {

	test('el cazador | lo puesto primero, las skills y las recetas', () => {
		expect(describirTrasfondo(RegistroDeTrasfondos.obtener('hunter'))).toEqual([
			'Starts with: a short bow (equipped), 20 arrows and a stone knife.',
			'Skills: bows 1, stealth 1.',
			'Knows how to make: arrows.',
		]);
	});

	test('el desertor | sin recetas', () => {
		expect(describirTrasfondo(RegistroDeTrasfondos.obtener('deserter'))).toEqual([
			'Starts with: a bronze sword (equipped) and a leather armor (equipped).',
			'Skills: long blades 1, dodge 1.',
		]);
	});

});

describe('el resumen del personaje (CRI-2)', () => {

	test('el soldado | el nombre, los atributos con la raza, la vida y lo que lleva; sin puntos', () => {
		const { lineas, puntos, avisos, motivo } = resumenDelPersonaje({
			raza: 'human', trasfondo: 'deserter', atributos: { STR: 2, CON: 2 }, traits: ['robust'], nombre: 'Aldric',
		});

		expect(lineas[0]).toBe('Aldric, human deserter');
		expect(lineas[1]).toBe('STR 12  DEX 10  INT 10  CUN 10  WIS 10  CON 14');
		expect(lineas[2]).toMatch(/^Health 70 · Vision 19/);
		expect(lineas).toContain('Traits: robust.');
		expect(lineas).toContain('Skills: long blades 1, dodge 1.');
		expect(puntos).toBe(0);
		expect(avisos).toEqual([]);
		expect(motivo).toBeUndefined();
	});

	test('una combinación difícil | sus avisos y el de la combinación', () => {
		const { avisos } = resumenDelPersonaje({ raza: 'dwarf', atributos: { STR: -3 }, traits: ['near_sighted'], nombre: 'Orsk' });

		expect(avisos).toContain('This combination is very hard: not recommended for a first game.');
	});

});

describe('elegir un personaje y crearlo (CRI-1, CRI-2)', () => {

	beforeEach(() => {
		usarAlmacen(almacenEnMemoria());
	});

	afterEach(() => {
		usarAlmacen(null);
	});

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
	}

	function ventana(): HTMLElement {
		return screen.getByRole('dialog', { name: 'Create your character' });
	}

	function resumen(): HTMLElement {
		return screen.getByLabelText('Your character');
	}

	function empezar(): HTMLElement {
		return within(ventana()).getByRole('button', { name: 'Start the game' });
	}

	test('después del modo | los personajes armados, el recomendado primero; después crear uno y uno aleatorio', async () => {
		await renderizarMenu();

		const opciones = within(screen.getByRole('listbox', { name: 'Characters' })).getAllByRole('option');
		expect(opciones[0]).toHaveTextContent('a) Soldier: human deserter (recommended)');
		expect(opciones.map((opcion) => opcion.textContent)).toEqual(expect.arrayContaining([
			expect.stringMatching(/Create your own/),
			expect.stringMatching(/Random character/),
		]));
		expect(screen.getByRole('dialog', { name: 'New game' })).toHaveTextContent('Choose a character');
	});

	test('el soldado | abre la creación con todo cargado y empieza con eso y un nombre humano', async () => {
		await renderizarMenu();

		fireEvent.click(screen.getByRole('option', { name: /Soldier/ }));

		expect(resumen()).toHaveTextContent('human deserter');
		expect(resumen()).toHaveTextContent('STR 12');
		expect(resumen()).toHaveTextContent('CON 14');
		expect(resumen()).toHaveTextContent('Traits: robust.');
		expect(resumen()).toHaveTextContent('Points left: 0');

		fireEvent.click(empezar());

		expect(await screen.findByText('pantalla de juego')).toBeInTheDocument();
		const jugador = useStore.getState().player;
		expect(jugador).toMatchObject({ raza: 'human', trasfondo: 'deserter', atributos: { STR: 2, CON: 2 }, traits: ['robust'] });
		expect(RegistroDeRazas.obtener('human').nombres).toContain(jugador.nombrePropio);
	});

	test('crear uno propio | humano, vagabundo y 6 puntos; los atributos se suben con las flechas y tienen tope', async () => {
		await renderizarMenu();
		fireEvent.click(screen.getByRole('option', { name: /Create your own/ }));

		expect(resumen()).toHaveTextContent('human wanderer');
		expect(resumen()).toHaveTextContent('Points left: 6');
		expect(resumen()).toHaveTextContent('Unspent points are lost.');

		fireEvent.click(screen.getByRole('tab', { name: 'Attributes' }));
		teclear('ArrowRight');

		expect(within(screen.getByRole('listbox', { name: 'Attributes' })).getAllByRole('option')[0]).toHaveTextContent('Strength11');
		expect(resumen()).toHaveTextContent('Points left: 5');

		['ArrowRight', 'ArrowRight', 'ArrowRight'].forEach(teclear);
		const subir = screen.getByRole('button', { name: 'Raise Strength' });
		expect(subir).toBeDisabled();
		expect(subir).toHaveAttribute('title', 'Strength can\'t go above 14.');
		fireEvent.click(screen.getByRole('button', { name: 'Lower Strength' }));
		expect(resumen()).toHaveTextContent('STR 13');
	});

	test('Tab | pasa de pestaña; en Traits, ojo de halcón gasta un punto', async () => {
		await renderizarMenu();
		fireEvent.click(screen.getByRole('option', { name: /Create your own/ }));

		['Tab', 'Tab', 'Tab'].forEach(teclear);

		expect(screen.getByRole('tab', { name: 'Traits' })).toHaveAttribute('aria-selected', 'true');
		fireEvent.click(within(screen.getByRole('listbox', { name: 'Traits' })).getByRole('option', { name: /Hawk eye/ }));
		expect(resumen()).toHaveTextContent('Points left: 5');

		// Shift+Tab vuelve (MEN-1 de `specs/mejoras-menores.md`).
		fireEvent.keyDown(window, { key: 'Tab', code: 'Tab', shiftKey: true });
		expect(screen.getByRole('tab', { name: 'Attributes' })).toHaveAttribute('aria-selected', 'true');
	});

	test('el nombre | se escribe; vacío, no se puede empezar', async () => {
		await renderizarMenu();
		fireEvent.click(screen.getByRole('option', { name: /Create your own/ }));
		fireEvent.click(screen.getByRole('tab', { name: 'Name' }));

		Array.from({ length: 24 }).forEach(() => teclear('Backspace'));
		expect(empezar()).toBeDisabled();
		expect(empezar()).toHaveAttribute('title', 'Choose a name.');
		expect(within(screen.getByRole('listbox', { name: 'Name' })).getByRole('option', { name: /Start the game/ })).toHaveAttribute('aria-disabled', 'true');

		['Z', 'e', 'd'].forEach(teclear);

		expect(resumen()).toHaveTextContent('Zed, human wanderer');
		expect(empezar()).not.toBeDisabled();
	});

	test('una combinación difícil | el resumen avisa', async () => {
		await renderizarMenu();
		fireEvent.click(screen.getByRole('option', { name: /Create your own/ }));
		fireEvent.click(within(screen.getByRole('listbox', { name: 'Race' })).getByRole('option', { name: /Dwarf/ }));
		fireEvent.click(screen.getByRole('tab', { name: 'Attributes' }));
		['ArrowLeft', 'ArrowLeft', 'ArrowLeft'].forEach(teclear);
		fireEvent.click(screen.getByRole('tab', { name: 'Traits' }));
		fireEvent.click(within(screen.getByRole('listbox', { name: 'Traits' })).getByRole('option', { name: /Near-sighted/ }));

		expect(resumen()).toHaveTextContent('! This combination is very hard: not recommended for a first game.');
	});

	test('Random character | una elección válida; Escape vuelve a elegir un personaje', async () => {
		await renderizarMenu();
		fireEvent.click(screen.getByRole('option', { name: /Create your own/ }));

		fireEvent.click(within(ventana()).getByRole('button', { name: 'Random character' }));

		expect(empezar()).not.toBeDisabled();
		teclear('Escape');
		expect(screen.getByRole('listbox', { name: 'Characters' })).toBeInTheDocument();
	});

});

describe('el personaje en el juego (CRI-4)', () => {

	beforeEach(() => {
		EventManager.reiniciar();
	});

	test('el sidebar | muestra el nombre', () => {
		comenzarNuevaPartida('normal', { raza: 'human', nombre: 'Aldric' });
		sincronizarSidebar();

		render(
			<MemoryRouter initialEntries={ ['/game screen'] }>
				<Route path="/game screen" component={ SideBarVC } />
			</MemoryRouter>
		);

		expect(screen.getByText('Aldric')).toBeInTheDocument();
	});

	test('la pantalla del personaje de un cazador | Background después de Race, con lo que da', () => {
		const lineas = vistaDelPersonaje(EntidadFactory.crearEntidad('player', { raza: 'elf', trasfondo: 'hunter' }));

		expect(lineas.map(({ grupo }) => grupo).slice(0, 2)).toEqual(['Race', 'Background']);
		expect(lineas[1]).toMatchObject({ texto: 'Hunter' });
		expect(lineas[1].detalle).toContain('Skills: bows 1, stealth 1.');
	});

});
