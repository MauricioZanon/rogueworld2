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
import BarraDeAcciones from '../../src/vistas/gamescreen/components/BarraDeAcciones';
import CapaDeVentanas from '../../src/vistas/gamescreen/components/CapaDeVentanas';
import SideBarVC from '../../src/vistas/gamescreen/components/SideBarVC';
import PlayerViewController from '../../src/vistas/gamescreen/controllers/PlayerViewController';
import { TECLAS_POR_DEFECTO, usarTeclas } from '../../src/vistas/gamescreen/controllers/teclas';
import { describirParaElJugador } from '../../src/vistas/gamescreen/utils/describirTile';
import { escucharItems } from '../../src/vistas/gamescreen/utils/mensajesDeItems';
import { sincronizarSidebar } from '../../src/vistas/gamescreen/utils/sincronizarSidebar';

/** La interfaz del equipo (spec `specs/archivo/equipo.md`, punto 4). */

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

function teclear(tecla: string): void {
	fireEvent.keyDown(window, { key: tecla, code: '' });
}

function mensajes(): string[] {
	return useStore.getState().mensajesConsola.map((mensaje) => mensaje.getMensaje().map((parte) => parte.texto).join(''));
}

function ventanaEquipo(): HTMLElement {
	return screen.getByRole('dialog', { name: 'Equipo' });
}

function ranura(nombre: RegExp): HTMLElement {
	return within(screen.getByRole('listbox', { name: 'Ranuras' })).getByRole('option', { name: nombre });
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
			tile(x, y).terreno = EntidadFactory.obtenerDefinicion('piso_tierra');
			tile(x, y).actor = null;
		}
	}
	EventManager.reiniciar();
	Eventos.reiniciar();
	jugador = EntidadFactory.crearEntidad('jugador');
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

	test('e | abre la ventana con las siete ranuras, con letras, y la mano principal vacía', () => {
		renderizar();
		const turno = jugador.aiComp.proximoTurno;

		teclear('e');

		const opciones = within(ventanaEquipo()).getAllByRole('option');
		expect(opciones).toHaveLength(7);
		expect(ranura(/Mano principal/)).toHaveTextContent('a)');
		expect(ranura(/Mano principal/)).toHaveTextContent(/vacía/);
		['Mano secundaria', 'Cabeza', 'Torso', 'Piernas', 'Pies', 'Espalda'].forEach((nombre) => {
			expect(ranura(new RegExp(nombre))).toBeInTheDocument();
		});
		expect(ventanaEquipo()).toHaveTextContent(/Ataque 1–4/);
		expect(ventanaEquipo()).toHaveTextContent(/Armadura 0/);
		expect(jugador.aiComp.proximoTurno).toBe(turno);
	});

	test('e otra vez o Escape | la cierra', () => {
		renderizar();
		teclear('e');

		teclear('e');

		expect(useStore.getState().ventana).toBeNull();
	});

	test('elegir la mano principal y la espada | la equipa, consume el turno, cierra y lo dice; elegirla otra vez y Quitar la quita', () => {
		const espada = darle('espada_corta');
		renderizar();
		const turno = jugador.aiComp.proximoTurno;
		teclear('e');

		fireEvent.click(ranura(/Mano principal/));
		fireEvent.click(screen.getByRole('option', { name: /short sword/ }));

		expect(itemEn(jugador, 'manoPrincipal')).toBe(espada);
		expect(jugador.aiComp.proximoTurno).toBeGreaterThan(turno);
		expect(useStore.getState().ventana).toBeNull();
		expect(mensajes()[0]).toBe('Te equipas: short sword.');

		siguienteTurno();
		teclear('e');
		expect(ranura(/Mano principal/)).toHaveTextContent(/short sword/);
		fireEvent.click(ranura(/Mano principal/));
		fireEvent.click(screen.getByRole('option', { name: /Quitar short sword/ }));

		expect(itemEn(jugador, 'manoPrincipal')).toBeUndefined();
		expect(jugador.inventarioComp.items).toContain(espada);
		expect(mensajes()[0]).toBe('Te quitas: short sword.');
	});

	test('con el teclado | la letra de la ranura y la del item', () => {
		const espada = darle('espada_corta');
		renderizar();
		teclear('e');

		teclear('a');
		teclear('a');

		expect(itemEn(jugador, 'manoPrincipal')).toBe(espada);
	});

	test('Escape en la lista de items | vuelve a las ranuras sin cerrar la ventana', () => {
		darle('espada_corta');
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

		expect(ranura(/Cabeza/)).toHaveAttribute('aria-disabled', 'true');
		expect(ranura(/Cabeza/)).toHaveTextContent('No llevas nada para la cabeza.');
	});

	test('con una lanza | la mano secundaria dice que la ocupa y no se puede elegir', () => {
		Acciones.equipar(jugador, darle('lanza'));
		renderizar();
		teclear('e');

		expect(ranura(/Mano secundaria/)).toHaveTextContent(/spear/);
		expect(ranura(/Mano secundaria/)).toHaveAttribute('aria-disabled', 'true');
	});

	test('una ranura ocupada | ofrece los items que van ahí para cambiar', () => {
		Acciones.equipar(jugador, darle('espada_corta'));
		const hacha = darle('hacha');
		renderizar();
		teclear('e');

		fireEvent.click(ranura(/Mano principal/));
		fireEvent.mouseEnter(screen.getByRole('option', { name: /axe/ }));
		expect(ventanaEquipo()).toHaveTextContent('Daño 3–8 (ahora 3–7)');
		expect(ventanaEquipo()).toHaveTextContent('Puntería 9 (ahora 10)');
		fireEvent.click(screen.getByRole('option', { name: /axe/ }));

		expect(itemEn(jugador, 'manoPrincipal')).toBe(hacha);
		expect(mensajes()[0]).toBe('Te equipas: axe (te quitas: short sword).');
	});

	test('cambiar de arma | el mensaje dice lo que se quitó', () => {
		Acciones.equipar(jugador, darle('escudo_madera'));
		darle('lanza');
		renderizar();
		teclear('e');

		fireEvent.click(ranura(/Mano principal/));
		fireEvent.click(screen.getByRole('option', { name: /spear/ }));

		expect(mensajes()[0]).toBe('Te equipas: spear (te quitas: wooden shield).');
	});

});

describe('la comparación con lo equipado (EQI-4)', () => {

	test('al resaltar la cota de malla | se ve qué cambia: la armadura y la esquiva', () => {
		darle('cota_malla');
		renderizar();
		teclear('e');
		fireEvent.click(ranura(/Torso/));

		fireEvent.mouseEnter(screen.getByRole('option', { name: /chain mail/ }));

		expect(ventanaEquipo()).toHaveTextContent('Armadura 2 (ahora 0)');
		expect(ventanaEquipo()).toHaveTextContent('Esquiva 9 (ahora 10)');
		expect(ventanaEquipo()).not.toHaveTextContent(/Puntería/);
	});

	test('un arma | compara el daño con el ataque actual', () => {
		darle('espada_corta');
		renderizar();
		teclear('e');
		fireEvent.click(ranura(/Mano principal/));

		expect(ventanaEquipo()).toHaveTextContent('Daño 3–7 (ahora 1–4)');
	});

});

describe('equipar desde el inventario (EQI-3)', () => {

	test('la acción Equipar | equipa el item y cierra', () => {
		const cota = darle('armadura_cuero');
		renderizar();
		teclear('i');

		fireEvent.click(screen.getByRole('option', { name: /leather armor/ }));
		fireEvent.mouseEnter(screen.getByRole('option', { name: /Equipar/ }));
		expect(screen.getByRole('dialog', { name: 'Inventario' })).toHaveTextContent('Armadura 1 (ahora 0)');
		fireEvent.click(screen.getByRole('option', { name: /Equipar/ }));

		expect(itemEn(jugador, 'torso')).toBe(cota);
		expect(useStore.getState().ventana).toBeNull();
	});

	test('el pan | no tiene la acción Equipar', () => {
		renderizar();
		teclear('i');

		fireEvent.click(screen.getByRole('option', { name: /bread/ }));

		expect(screen.queryByRole('option', { name: /Equipar/ })).not.toBeInTheDocument();
		expect(screen.getByRole('option', { name: /Soltar/ })).toBeInTheDocument();
	});

});

describe('la barra de acciones (EQI-1)', () => {

	test('"Equipo" | abre la ventana; con la partida terminada, está deshabilitado', () => {
		render(<BarraDeAcciones />);
		act(() => sincronizarSidebar());

		fireEvent.click(screen.getByRole('button', { name: /^Equipo/ }));
		expect(useStore.getState().ventana?.tipo).toBe('equipo');
		act(() => useStore.getState().setVentana(null));

		EventManager.terminarPartida();
		act(() => sincronizarSidebar());
		expect(screen.getByRole('button', { name: /^Equipo/ })).toBeDisabled();
	});

});

describe('el sidebar (EQI-6)', () => {

	test('muestra el ataque con el arma y la armadura con su explicación', () => {
		Acciones.equipar(jugador, darle('espada_corta'));
		Acciones.equipar(jugador, darle('armadura_cuero'));
		render(<MemoryRouter><SideBarVC /></MemoryRouter>);

		act(() => sincronizarSidebar());

		expect(screen.getByText('Ataque 3–7 (short sword)')).toBeInTheDocument();
		expect(screen.getByText('Armadura 1')).toHaveAttribute('title', 'Armadura 1: natural 0, +1 (leather armor)');
	});

});

describe('lo que lleva un actor (EQI-7)', () => {

	test('un goblin a la vista | "Lleva: rusty dagger", después de su nombre', () => {
		tile(3, 1).actor = EntidadFactory.crearEntidad('goblin');
		calcularFOV(jugador);

		const descripcion = describirParaElJugador(tile(3, 1).posicion, jugador);

		expect(descripcion[0]).toBe('Goblin');
		expect(descripcion[1]).toBe('Lleva: rusty dagger');
	});

	test('el jugador | no dice lo que lleva', () => {
		Acciones.equipar(jugador, darle('espada_corta'));

		expect(describirParaElJugador(jugador.posicion, jugador)).not.toContain('Lleva: short sword');
	});

});
