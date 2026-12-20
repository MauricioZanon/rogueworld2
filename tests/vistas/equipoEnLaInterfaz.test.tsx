import { act, fireEvent, render, screen, within } from '@testing-library/react';
import React from 'react';
import { MemoryRouter, Route } from 'react-router-dom';
import Acciones from '../../src/entidades/acciones/Acciones';
import Actor from '../../src/entidades/Actor';
import EntidadFactory from '../../src/entidades/EntidadFactory';
import { itemEn } from '../../src/entidades/equipo';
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
import SideBarVC from '../../src/vistas/gamescreen/components/SideBarVC';
import PlayerViewController from '../../src/vistas/gamescreen/controllers/PlayerViewController';
import { TECLAS_POR_DEFECTO, usarTeclas } from '../../src/vistas/gamescreen/controllers/teclas';
import { describirParaElJugador } from '../../src/vistas/gamescreen/utils/describirTile';
import { escucharItems } from '../../src/vistas/gamescreen/utils/mensajesDeItems';
import { sincronizarSidebar } from '../../src/vistas/gamescreen/utils/sincronizarSidebar';
import { conTodoIluminado } from '../luzDePrueba';
import { yaLoDescubrio } from '../sigiloDePrueba';

conTodoIluminado();

/** La interfaz del equipo (spec `specs/archivo/10-equipo.md`, punto 4). */

/** En `z = 1` todo es pared salvo lo que se excava. */
function tile(x: number, y: number): Tile {
	return Mapa.obtenerTile(obtenerLocal({ x, y, z: 1 }));
}

function darle(id: string): Item {
	const item = EntidadFactory.crearItem(id as IdEntidad);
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
		fireEvent.keyDown(window, { key: 'ArrowDown' });
	}
	expect(opcion).toHaveAttribute('aria-selected', 'true');
}

function teclear(tecla: string): void {
	fireEvent.keyDown(window, { key: tecla, code: '' });
}

function mensajes(): string[] {
	return useStore.getState().mensajesConsola.map((mensaje) => mensaje.getMensaje().map((parte) => parte.texto).join(''));
}

function ventanaEquipo(): HTMLElement {
	return screen.getByRole('dialog', { name: 'Equipment' });
}

function ranura(nombre: RegExp): HTMLElement {
	return within(screen.getByRole('listbox', { name: 'Slots' })).getByRole('option', { name: nombre });
}

/** Le devuelve el turno al jugador: con solo él en la cola, el juego avanza hasta su próximo turno. */
function siguienteTurno(): void {
	act(() => EventManager.avanzar());
}

beforeEach(() => {
	RNG.setSemilla('equipo en la interfaz');
	Mapa.reiniciar();
	for (let x = 0; x <= 6; x++) {
		for (let y = 0; y <= 6; y++) {
			tile(x, y).terreno = EntidadFactory.obtenerDefinicion('dirt_floor');
			tile(x, y).actor = null;
		}
	}
	EventManager.reiniciar();
	Eventos.reiniciar();
	jugador = EntidadFactory.crearEntidad('player');
	tile(1, 1).actor = jugador;
	useStore.getState().usarComoPlayer(jugador);
	useStore.setState({ mirada: null, accionPendiente: null, ventana: null, mensajesConsola: [], partidaTerminada: false });
	calcularFOV(jugador);
	reiniciarTeclado();
	usarTeclas(TECLAS_POR_DEFECTO);
	dejarDeEscuchar = escucharItems();
});

afterEach(() => dejarDeEscuchar());

describe('la ventana de equipo (EQI-1, EQI-2)', () => {

	test('e | abre la ventana con las diez ranuras, con letras, y la mano principal vacía', () => {
		renderizar();
		const turno = jugador.aiComp.proximoTurno;

		teclear('e');

		const opciones = within(ventanaEquipo()).getAllByRole('option');
		expect(opciones).toHaveLength(10);
		expect(ranura(/Main hand/)).toHaveTextContent('a)');
		expect(ranura(/Main hand/)).toHaveTextContent(/empty/);
		['Off hand', 'Head', 'Torso', 'Arms', 'Legs', 'Feet', 'Back', 'Neck', 'Ring'].forEach((nombre) => {
			expect(ranura(new RegExp(nombre))).toBeInTheDocument();
		});
		expect(ventanaEquipo()).toHaveTextContent(/Attack 1–4/);
		expect(ventanaEquipo()).toHaveTextContent('Armor: Head 0, Torso 0, Arms 0, Legs 0');
		expect(jugador.aiComp.proximoTurno).toBe(turno);
	});

	test('e otra vez o Escape | la cierra', () => {
		renderizar();
		teclear('e');

		teclear('e');

		expect(useStore.getState().ventana).toBeNull();
	});

	test('elegir la mano principal y la espada | la equipa, consume el turno, cierra y lo dice; elegirla otra vez y Quitar la quita', () => {
		const espada = darle('short_sword');
		renderizar();
		const turno = jugador.aiComp.proximoTurno;
		teclear('e');

		fireEvent.click(ranura(/Main hand/));
		fireEvent.click(screen.getByRole('option', { name: /short sword/ }));

		expect(itemEn(jugador, 'manoPrincipal')).toBe(espada);
		expect(jugador.aiComp.proximoTurno).toBeGreaterThan(turno);
		expect(useStore.getState().ventana).toBeNull();
		expect(mensajes()[0]).toBe('You equip: short sword.');

		siguienteTurno();
		teclear('e');
		expect(ranura(/Main hand/)).toHaveTextContent(/short sword/);
		fireEvent.click(ranura(/Main hand/));
		fireEvent.click(screen.getByRole('option', { name: /Remove short sword/ }));

		expect(itemEn(jugador, 'manoPrincipal')).toBeUndefined();
		expect(jugador.inventarioComp.items).toContain(espada);
		expect(mensajes()[0]).toBe('You remove: short sword.');
	});

	test('con el teclado | la letra de la ranura y la del item', () => {
		const espada = darle('short_sword');
		renderizar();
		teclear('e');

		teclear('a');
		teclear('a');

		expect(itemEn(jugador, 'manoPrincipal')).toBe(espada);
	});

	test('Escape en la lista de items | vuelve a las ranuras sin cerrar la ventana', () => {
		darle('short_sword');
		renderizar();
		teclear('e');
		teclear('a');

		teclear('Escape');

		expect(useStore.getState().ventana?.tipo).toBe('equipo');
		expect(screen.queryByRole('option', { name: /short sword/ })).not.toBeInTheDocument();
	});

	test('una ranura vacía sin nada para ponerse | deshabilitada con el motivo', () => {
		renderizar();
		teclear('e');

		expect(ranura(/Head/)).toHaveAttribute('aria-disabled', 'true');
		expect(ranura(/Head/)).toHaveTextContent('You have nothing for the head.');
	});

	test('con una lanza | la mano secundaria dice que la ocupa y no se puede elegir', () => {
		Acciones.equipar(jugador, darle('spear'));
		renderizar();
		teclear('e');

		expect(ranura(/Off hand/)).toHaveTextContent(/spear/);
		expect(ranura(/Off hand/)).toHaveAttribute('aria-disabled', 'true');
	});

	test('una ranura ocupada | ofrece los items que van ahí para cambiar', () => {
		Acciones.equipar(jugador, darle('short_sword'));
		const hacha = darle('axe');
		renderizar();
		teclear('e');

		fireEvent.click(ranura(/Main hand/));
		resaltarConFlechas(screen.getByRole('option', { name: /axe/ }));
		expect(ventanaEquipo()).toHaveTextContent('Damage 3–8 (now 3–7)');
		expect(ventanaEquipo()).toHaveTextContent('Accuracy 9 (now 10)');
		fireEvent.click(screen.getByRole('option', { name: /axe/ }));

		expect(itemEn(jugador, 'manoPrincipal')).toBe(hacha);
		expect(mensajes()[0]).toBe('You equip: axe (you remove: short sword).');
	});

	test('cambiar de arma | el mensaje dice lo que se quitó', () => {
		Acciones.equipar(jugador, darle('wooden_shield'));
		darle('spear');
		renderizar();
		teclear('e');

		fireEvent.click(ranura(/Main hand/));
		fireEvent.click(screen.getByRole('option', { name: /spear/ }));

		expect(mensajes()[0]).toBe('You equip: spear (you remove: wooden shield).');
	});

});

describe('la comparación con lo equipado (EQI-4)', () => {

	test('al resaltar la cota de malla | se ve qué cambia: la armadura, la esquiva y el estorbo', () => {
		darle('chain_mail');
		renderizar();
		teclear('e');
		fireEvent.click(ranura(/Torso/));

		resaltarConFlechas(screen.getByRole('option', { name: /chain mail/ }));

		expect(ventanaEquipo()).toHaveTextContent('Armor: Torso 2 (now 0), Arms 2 (now 0)');
		expect(ventanaEquipo()).toHaveTextContent('Dodge 6 (now 10)');
		// ESB-4 de `specs/archivo/49-stamina-encumbrance-y-velocidad.md`.
		expect(ventanaEquipo()).toHaveTextContent('Bulk 4 (now 0)');
		expect(ventanaEquipo()).not.toHaveTextContent(/Accuracy/);
	});

	test('un arma | compara el daño con el ataque actual', () => {
		darle('short_sword');
		renderizar();
		teclear('e');
		fireEvent.click(ranura(/Main hand/));

		expect(ventanaEquipo()).toHaveTextContent('Damage 3–7 (now 1–4)');
	});

});

describe('equipar desde el inventario (EQI-3)', () => {

	test('la acción Equipar | equipa el item y cierra', () => {
		const cota = darle('leather_armor');
		renderizar();
		teclear('i');

		fireEvent.click(screen.getByRole('option', { name: /leather armor/ }));
		resaltarConFlechas(screen.getByRole('option', { name: /Equip/ }));
		expect(screen.getByRole('dialog', { name: 'Inventory' })).toHaveTextContent('Armor: Torso 1 (now 0), Arms 1 (now 0)');
		fireEvent.click(screen.getByRole('option', { name: /Equip/ }));

		expect(itemEn(jugador, 'torso')).toBe(cota);
		expect(useStore.getState().ventana).toBeNull();
	});

	test('el pan | no tiene la acción Equipar', () => {
		renderizar();
		teclear('i');

		fireEvent.click(screen.getByRole('option', { name: /bread/ }));

		expect(screen.queryByRole('option', { name: /Equip/ })).not.toBeInTheDocument();
		expect(screen.getByRole('option', { name: /Drop/ })).toBeInTheDocument();
	});

});

describe('el menú de acciones (EQI-1)', () => {

	test('"Equipo" | abre la ventana; con la partida terminada, está deshabilitado', () => {
		const { unmount } = render(<VentanaAcciones />);

		fireEvent.click(screen.getByRole('option', { name: /^Equipment/ }));
		expect(useStore.getState().ventana?.tipo).toBe('equipo');
		unmount();

		EventManager.terminarPartida();
		render(<VentanaAcciones />);
		expect(screen.getByRole('option', { name: /^Equipment/ })).toHaveAttribute('aria-disabled', 'true');
	});

});

describe('el ataque y la armadura (EQI-6)', () => {

	test('la ventana de equipo | muestra el ataque con el arma y la armadura con su explicación', () => {
		Acciones.equipar(jugador, darle('short_sword'));
		Acciones.equipar(jugador, darle('leather_armor'));
		renderizar();

		act(() => teclear('e'));

		expect(within(ventanaEquipo()).getByText('Attack 3–7 (short sword)')).toBeInTheDocument();
		expect(within(ventanaEquipo()).getByText('Armor: Head 0, Torso 1, Arms 1, Legs 0')).toHaveAttribute('title', expect.stringContaining('(Armor 0: natural 0)'));
	});

	test('el sidebar | no muestra ni el ataque ni la armadura', () => {
		Acciones.equipar(jugador, darle('short_sword'));
		render(<MemoryRouter><SideBarVC /></MemoryRouter>);

		act(() => sincronizarSidebar());

		expect(screen.queryByText(/Attack|Armor/)).toBeNull();
	});

});

describe('lo que lleva un actor (EQI-7)', () => {

	test('un goblin a la vista | "Lleva: rusty dagger", después de su nombre', () => {
		tile(3, 1).actor = yaLoDescubrio(EntidadFactory.crearEntidad('goblin'));
		calcularFOV(jugador);

		const descripcion = describirParaElJugador(tile(3, 1).posicion, jugador);

		expect(descripcion[0]).toBe('Goblin');
		expect(descripcion[1]).toBe('Carries: rusty dagger');
	});

	test('el jugador | no dice lo que lleva', () => {
		Acciones.equipar(jugador, darle('short_sword'));

		expect(describirParaElJugador(jugador.posicion, jugador)).not.toContain('Carries: short sword');
	});

});
