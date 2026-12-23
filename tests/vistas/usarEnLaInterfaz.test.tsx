import { soloConPan } from '../inventarioDePrueba';
import { act, fireEvent, render, screen, within } from '@testing-library/react';
import React from 'react';
import { MemoryRouter, Route } from 'react-router-dom';
import Actor from '../../src/entidades/Actor';
import { Efectos } from '../../src/entidades/efectos/Efectos';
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
import VentanaAcciones from '../../src/vistas/gamescreen/components/VentanaAcciones';
import CapaDeVentanas from '../../src/vistas/gamescreen/components/CapaDeVentanas';
import PlayerViewController from '../../src/vistas/gamescreen/controllers/PlayerViewController';
import { TECLAS_POR_DEFECTO, usarTeclas } from '../../src/vistas/gamescreen/controllers/teclas';
import { describirItem } from '../../src/vistas/gamescreen/utils/describirItem';
import { escucharItems } from '../../src/vistas/gamescreen/utils/mensajesDeItems';
import { sincronizarSidebar } from '../../src/vistas/gamescreen/utils/sincronizarSidebar';

/** Usar items en la interfaz (spec `specs/archivo/11-usar-items.md`, punto 3). */

/** En `z = 1` todo es pared salvo lo que se excava. */
function tile(x: number, y: number): Tile {
	return Mapa.obtenerTile(obtenerLocal({ x, y, z: 1 }));
}

function darle(id: string, cantidad = 1): Item {
	const item = EntidadFactory.crearItem(id as IdEntidad, cantidad);
	jugador.inventarioComp.items.push(item);
	return item;
}

let jugador: Actor;
let dejarDeEscuchar: () => void;

/** Como `GameScreenVC`: el controlador del jugador es el dueño del teclado de abajo, y las ventanas se dibujan encima. */
function renderizar(): void {
	capturarTeclado((evento) => PlayerViewController.resolverKeyDown(evento, jest.fn()), { alFondo: true });
	render(
		<MemoryRouter initialEntries={ ['/game screen'] }>
			<Route path="/game screen" component={ CapaDeVentanas } />
		</MemoryRouter>
	);
}

/** Resalta la opción con las flechas (pasar el mouse no resalta, y un clic la elige). */
function resaltarConFlechas(opcion: HTMLElement): void {
	for (let i = 0; i < 50 && opcion.getAttribute('aria-selected') !== 'true'; i++) {
		teclear('ArrowDown');
	}
	expect(opcion).toHaveAttribute('aria-selected', 'true');
}

function teclear(tecla: string): void {
	fireEvent.keyDown(window, { key: tecla, code: '', shiftKey: tecla !== tecla.toLowerCase() });
}

function mensajes(): string[] {
	return useStore.getState().mensajesConsola.map((mensaje) => mensaje.getMensaje().map((parte) => parte.texto).join(''));
}

function ventana(nombre: string): HTMLElement {
	return screen.getByRole('dialog', { name: nombre });
}

function opcionDelItem(nombre: RegExp): HTMLElement {
	return within(screen.getByRole('listbox', { name: 'Items' })).getByRole('option', { name: nombre });
}

beforeEach(() => {
	RNG.setSemilla('usar en la interfaz');
	Mapa.reiniciar();
	for (let x = 0; x <= 4; x++) {
		for (let y = 0; y <= 4; y++) {
			tile(x, y).terreno = EntidadFactory.obtenerDefinicion('dirt_floor');
			tile(x, y).actor = null;
		}
	}
	EventManager.reiniciar();
	Eventos.reiniciar();
	jugador = soloConPan(EntidadFactory.crearEntidad('player'));
	tile(1, 1).actor = jugador;
	useStore.getState().usarComoPlayer(jugador);
	useStore.setState({ mirada: null, accionPendiente: null, ventana: null, mensajesConsola: [], partidaTerminada: false });
	calcularFOV(jugador);
	reiniciarTeclado();
	usarTeclas(TECLAS_POR_DEFECTO);
	dejarDeEscuchar = escucharItems();
});

afterEach(() => dejarDeEscuchar());

describe('el comando usar (USOI-1, USOI-2)', () => {

	test('a | abre ¿Qué usas? con la poción y el pan, sin la daga; con la vida llena, la poción tiene su motivo', () => {
		darle('healing_potion');
		darle('rusty_dagger');
		renderizar();

		teclear('a');

		const lista = within(ventana('Use what?'));
		expect(lista.getAllByRole('option')).toHaveLength(2);
		expect(opcionDelItem(/healing potion/)).toHaveAttribute('aria-disabled', 'true');
		expect(opcionDelItem(/healing potion/)).toHaveTextContent('It wouldn\'t do anything: you\'re already at full health.');
		expect(lista.queryByRole('option', { name: /rusty dagger/ })).not.toBeInTheDocument();
	});

	test('elegir el pan | empieza a comerlo (se come despacio: NECI-4 de specs/archivo/15-necesidades.md) y cierra la ventana', () => {
		renderizar();
		const turno = jugador.aiComp.proximoTurno;
		teclear('a');

		fireEvent.click(opcionDelItem(/bread/));

		expect(jugador.actividad?.id).toBe('comer');
		expect(jugador.aiComp.proximoTurno).toBe(turno);
		expect(useStore.getState().ventana).toBeNull();
	});

	test('elegir la poción herido | la bebe, consume el turno, cierra la ventana y lo dice', () => {
		darle('healing_potion');
		jugador.statsComp.salud.actual = 10;
		renderizar();
		const turno = jugador.aiComp.proximoTurno;
		teclear('a');

		fireEvent.click(opcionDelItem(/healing potion/));

		expect(jugador.inventarioComp.items.map(({ id }) => id)).toEqual(['bread']);
		expect(jugador.aiComp.proximoTurno).toBeGreaterThan(turno);
		expect(useStore.getState().ventana).toBeNull();
		expect(mensajes()).toContain('You drink: healing potion. You recover 20 health.');
	});

	test('E | abre ¿Qué comes o bebes? con lo que se come o se bebe', () => {
		darle('healing_potion');
		renderizar();

		teclear('E');

		expect(within(ventana('Eat or drink what?')).getAllByRole('option')).toHaveLength(2);
	});

	test('E sin nada para comer ni beber | no abre la ventana y lo dice', () => {
		jugador.inventarioComp.items = [];
		renderizar();

		teclear('E');

		expect(useStore.getState().ventana).toBeNull();
		expect(mensajes()[0]).toBe('You aren\'t carrying anything to eat or drink.');
	});

	test('a sin nada que usar | no abre la ventana y lo dice', () => {
		jugador.inventarioComp.items = [];
		renderizar();

		teclear('a');

		expect(useStore.getState().ventana).toBeNull();
		expect(mensajes()[0]).toBe('You aren\'t carrying anything you can use.');
	});

});

describe('la acción de uso en el inventario (USOI-3, USOI-5)', () => {

	test('la poción con 30 de vida | Beber, con la tecla E, antes de Soltar; elegirla la bebe y lo dice', () => {
		jugador.statsComp.salud.actual = 30;
		darle('healing_potion');
		renderizar();
		teclear('i');

		fireEvent.click(opcionDelItem(/healing potion/));
		const acciones = within(screen.getByRole('listbox', { name: 'Actions' })).getAllByRole('option');
		expect(acciones.map((accion) => accion.textContent)).toEqual([expect.stringMatching(/^Drink.*E/), expect.stringMatching(/^Throw.*t/), expect.stringMatching(/^Drop/), expect.stringMatching(/^Look up/)]);
		fireEvent.click(acciones[0]);

		expect(jugador.statsComp.salud.actual).toBe(50);
		expect(useStore.getState().ventana).toBeNull();
		expect(mensajes()[0]).toBe('You drink: healing potion. You recover 20 health.');
	});

	test('la tecla de la acción | la elige', () => {
		renderizar();
		teclear('i');
		fireEvent.click(opcionDelItem(/bread/));

		teclear('E');

		expect(jugador.actividad?.id).toBe('comer');
	});

	test('la poción con la vida llena | Beber deshabilitado con el motivo', () => {
		darle('healing_potion');
		renderizar();
		teclear('i');

		fireEvent.click(opcionDelItem(/healing potion/));

		const beber = screen.getByRole('option', { name: /Drink/ });
		expect(beber).toHaveAttribute('aria-disabled', 'true');
		expect(beber).toHaveTextContent('It wouldn\'t do anything: you\'re already at full health.');
	});

	test('la daga | no tiene acción de uso', () => {
		darle('rusty_dagger');
		renderizar();
		teclear('i');

		fireEvent.click(opcionDelItem(/rusty dagger/));

		expect(screen.queryByRole('option', { name: /Usar|Comer|Beber/ })).not.toBeInTheDocument();
	});

});

describe('la descripción de los items (USOI-4)', () => {

	test('al resaltar la poción en el inventario | se ve lo que hace y su peso', () => {
		darle('healing_potion');
		renderizar();
		teclear('i');

		resaltarConFlechas(opcionDelItem(/healing potion/));

		expect(ventana('Inventory')).toHaveTextContent('Heals 20 health.');
		expect(ventana('Inventory')).toHaveTextContent(/Weighs [\d.]+ kg\./);
	});

	test('la cota de malla | dónde se lleva, la armadura y el estorbo', () => {
		const descripcion = describirItem(EntidadFactory.crearItem('chain_mail' as IdEntidad));

		expect(descripcion).toEqual(expect.arrayContaining(['Worn on the torso.', 'Armor +2.', 'Bulk 4: -4 dodge, -8 stealth, -8 spellcasting, and everything that tires you costs 20 % more stamina.']));
	});

	test('el pan | el efecto, con su duración y su descripción', () => {
		const descripcion = describirItem(EntidadFactory.crearItem('bread'));

		expect(descripcion[0]).toMatch(/^Effect: well fed \(2 min\): /);
	});

	test('el antídoto | lo que quita', () => {
		expect(describirItem(EntidadFactory.crearItem('antidote' as IdEntidad))).toContain('Removes: poisoned, sick, stomach-sick.');
	});

	test('las armas | de una o de dos manos, con su daño y sus modificadores', () => {
		expect(describirItem(EntidadFactory.crearItem('short_sword'))).toContain('One-handed weapon: damage 3–7.');
		expect(describirItem(EntidadFactory.crearItem('spear'))).toContain('Two-handed weapon: damage 4–9.');
		expect(describirItem(EntidadFactory.crearItem('axe'))).toContain('Accuracy -1.');
	});

	test('una pila | el peso de cada uno y el total', () => {
		expect(describirItem(EntidadFactory.crearItem('arrow', 20))).toContain('Weighs 0.02 kg each (0.4 kg in total).');
	});

});

describe('el menú de acciones y la ayuda (USOI-1)', () => {

	test('"Usar" | abre el modo usar; sin items usables, deshabilitado con el motivo', () => {
		const { unmount } = render(<VentanaAcciones />);

		fireEvent.click(screen.getByRole('option', { name: /^Use/ }));
		expect(useStore.getState().ventana).toMatchObject({ tipo: 'inventario', modo: 'usar' });
		unmount();

		jugador.inventarioComp.items = [];
		render(<VentanaAcciones />);
		expect(screen.getByRole('option', { name: /^Use/ })).toHaveAttribute('aria-disabled', 'true');
		expect(screen.getByRole('option', { name: /^Use/ })).toHaveAttribute('title', expect.stringContaining('You aren\'t carrying anything you can use.'));
	});

	test('la ayuda | muestra los dos comandos con sus teclas', () => {
		renderizar();

		teclear('?');

		expect(ventana('Help')).toHaveTextContent('Use: a');
		expect(ventana('Help')).toHaveTextContent('Eat or drink: E');
	});

});
