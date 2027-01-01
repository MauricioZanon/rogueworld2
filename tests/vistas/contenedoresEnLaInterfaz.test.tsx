import { fireEvent, render, screen, within } from '@testing-library/react';
import React from 'react';
import { MemoryRouter, Route } from 'react-router-dom';
import Actor from '../../src/entidades/Actor';
import { CARGA_MAXIMA } from '../../src/entidades/encumbrance';
import EntidadFactory from '../../src/entidades/EntidadFactory';
import { agregarAlInventario } from '../../src/entidades/inventario';
import { Stats } from '../../src/entidades/stats/stats';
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
import CapaDeVentanas from '../../src/vistas/gamescreen/components/CapaDeVentanas';
import { seccionesDeLaAyuda } from '../../src/vistas/gamescreen/controllers/ayuda';
import { COMANDOS_DEL_MENU } from '../../src/vistas/gamescreen/controllers/menuDeAcciones';
import { opcionesDelMenu } from '../../src/vistas/gamescreen/controllers/menuContextual';
import PlayerViewController from '../../src/vistas/gamescreen/controllers/PlayerViewController';
import { describirTile } from '../../src/vistas/gamescreen/utils/describirTile';
import { escucharItems } from '../../src/vistas/gamescreen/utils/mensajesDeItems';
import { sincronizarSidebar } from '../../src/vistas/gamescreen/utils/sincronizarSidebar';
import { conTodoIluminado } from '../luzDePrueba';

conTodoIluminado();

/**
 * La pantalla de dos columnas de los contenedores (spec `specs/archivo/24-contenedores.md`, punto 6). En `z = 1`, una sala de
 * piso de tierra de (6, 8) a (14, 12), rodeada de paredes con una puerta cerrada en (10, 7): el jugador está en
 * (10, 10) y el cofre, al norte, en (10, 9).
 */

function tile(x: number, y: number): Tile {
	return Mapa.obtenerTile(obtenerLocal({ x, y, z: 1 }));
}

function poner(x: number, y: number, terreno: IdEntidad): Tile {
	const elTile = tile(x, y);
	elTile.terreno = EntidadFactory.obtenerDefinicion(terreno);
	return elTile;
}

function crear(id: string, cantidad = 1): Item {
	return EntidadFactory.crearItem(id as IdEntidad, cantidad);
}

function cuantas(id: string): number {
	return jugador.inventarioComp.items.filter((item) => item.id === id).reduce((total, item) => total + item.cantidad, 0);
}

function renderizar(): void {
	capturarTeclado((evento) => PlayerViewController.resolverKeyDown(evento, jest.fn()), { alFondo: true });
	render(
		<MemoryRouter initialEntries={ ['/game screen'] }>
			<Route path="/game screen" component={ CapaDeVentanas } />
		</MemoryRouter>
	);
}

function teclear(tecla: string): void {
	fireEvent.keyDown(window, { key: tecla, code: '', shiftKey: tecla.length === 1 && tecla !== tecla.toLowerCase() });
}

function mensajes(): string[] {
	return useStore.getState().mensajesConsola.map((mensaje) => mensaje.getMensaje().map((parte) => parte.texto).join(''));
}

function pantalla(): HTMLElement {
	return screen.getByRole('dialog', { name: 'Move items' });
}

/** Abre la pantalla con `v` y pasa al cofre con Tab. */
function abrirElCofre(): void {
	teclear('v');
	teclear('Tab');
}

let jugador: Actor;
let cofre: Tile;
let dejarDeEscuchar: () => void;

beforeEach(() => {
	RNG.setSemilla('contenedores en la interfaz');
	Mapa.reiniciar();
	Eventos.reiniciar();
	EventManager.reiniciar();
	for (let x = 5; x <= 15; x++) {
		for (let y = 5; y <= 13; y++) {
			const dentro = x >= 6 && x <= 14 && y >= 8 && y <= 12;
			poner(x, y, dentro || y < 7 ? 'dirt_floor' : 'dirt_wall');
			tile(x, y).actor = null;
		}
	}
	poner(10, 7, 'closed_door');
	jugador = EntidadFactory.crearEntidad('player');
	jugador.inventarioComp.items.length = 0;
	tile(10, 10).actor = jugador;
	cofre = tile(10, 9);
	cofre.feature = EntidadFactory.obtenerDefinicion('wooden_chest');
	useStore.getState().usarComoPlayer(jugador);
	useStore.setState({ mirada: null, apuntado: null, accionPendiente: null, construccion: null, ventana: null, mensajesConsola: [] });
	calcularFOV(jugador);
	reiniciarTeclado();
	dejarDeEscuchar = escucharItems();
	EventManager.avanzar();
});

afterEach(() => {
	dejarDeEscuchar();
});

describe('abrir la pantalla (CTI-1, CTI-2)', () => {

	test('v | abre la pantalla con el suelo del jugador; Tab pasa al cofre de al lado', () => {
		renderizar();

		teclear('v');

		expect(within(pantalla()).getByRole('tab', { name: 'Here', selected: true })).toBeInTheDocument();
		expect(within(pantalla()).getByText('Ground here')).toBeInTheDocument();
		expect(within(pantalla()).getByText('You')).toBeInTheDocument();

		teclear('Tab');

		expect(within(pantalla()).getByRole('tab', { name: 'Wooden chest (N)', selected: true })).toBeInTheDocument();
		expect(within(pantalla()).getByText('Wooden chest (north)')).toBeInTheDocument();
		expect(within(pantalla()).getByText('0 / 60 kg')).toBeInTheDocument();
	});

	test('con tres lugares, Shift+Tab (MEN-1) | pasa al anterior', () => {
		tile(11, 10).agregarItem(crear('stone'));
		tile(9, 10).agregarItem(crear('stone'));
		renderizar();
		teclear('v');
		const lugares = within(pantalla()).getAllByRole('tab').map((pestaña) => pestaña.textContent);
		expect(lugares.length).toBeGreaterThan(2);

		fireEvent.keyDown(window, { key: 'Tab', code: 'Tab', shiftKey: true });

		expect(within(pantalla()).getByRole('tab', { selected: true })).toHaveTextContent(lugares[lugares.length - 1]);
	});

	test('el comando | está en la barra y en la ayuda, con sus teclas', () => {
		expect(COMANDOS_DEL_MENU).toContain('transferir');
		const acciones = seccionesDeLaAyuda().find(({ titulo }) => titulo === 'Actions');
		expect(acciones.lineas).toContainEqual({ nombre: 'Move items', teclas: ['v', '/'] });
	});

	test('el clic en un cofre de al lado | abre la pantalla en ese cofre', () => {
		renderizar();

		PlayerViewController.resolverClick(cofre);

		const ventana = useStore.getState().ventana;
		expect(ventana?.tipo === 'contenedores' && ventana.lugares[ventana.elegido].titulo).toBe('Wooden chest (north)');
	});

	test('el clic en un cofre cerrado con llave | la consola dice que está cerrado y no abre nada', () => {
		cofre.feature = EntidadFactory.obtenerDefinicion('locked_wooden_chest');
		renderizar();

		PlayerViewController.resolverClick(cofre);

		expect(useStore.getState().ventana).toBeNull();
		expect(mensajes()[0]).toBe('The wooden chest is locked.');
	});

	test('con varios items en el tile del jugador | el menú contextual ofrece elegir qué recoger, y lo abre', () => {
		tile(10, 10).agregarItem(crear('bread'));
		tile(10, 10).agregarItem(crear('stone', 3));

		const opcion = opcionesDelMenu(tile(10, 10).posicion).find(({ id }) => id === 'elegirQueRecoger');

		expect(opcion).toMatchObject({ texto: 'Choose what to pick up…', teclas: ['v', '/'] });
	});

	test('un cofre cerrado en la pantalla | muestra el motivo en vez de los items', () => {
		cofre.feature = EntidadFactory.obtenerDefinicion('locked_wooden_chest');
		cofre.agregarItem(crear('bread'));
		renderizar();

		abrirElCofre();

		expect(within(pantalla()).getByText('The wooden chest is locked.')).toBeInTheDocument();
		expect(within(pantalla()).queryByText(/bread/)).toBeNull();
	});

});

describe('pasar items (CTI-3, CTI-4, CTI-5)', () => {

	test('Enter sobre el pan del cofre | lo pasa al inventario en un turno, la pantalla sigue abierta y la consola lo dice', () => {
		cofre.agregarItem(crear('bread'));
		const turno = jugador.aiComp.proximoTurno;
		renderizar();
		abrirElCofre();

		teclear('Enter');

		expect(cuantas('bread')).toBe(1);
		expect(cofre.items).toEqual([]);
		expect(jugador.aiComp.proximoTurno).toBeGreaterThan(turno);
		expect(pantalla()).toBeInTheDocument();
		expect(within(pantalla()).getByRole('option', { name: /bread/ })).toBeInTheDocument();
		expect(mensajes()[0]).toBe('You take from the wooden chest: bread.');
	});

	test('guardar desde el inventario | la flecha izquierda pasa a la columna del jugador y Enter lo guarda', () => {
		agregarAlInventario(jugador, crear('short_sword'));
		renderizar();
		abrirElCofre();

		teclear('ArrowLeft');
		teclear('Enter');

		expect(cofre.items.map((item) => item.id)).toEqual(['short_sword']);
		expect(mensajes()[0]).toBe('You put in the wooden chest: short sword.');
	});

	test('20 flechas | pregunta cuántas, con todas; elegir 5 deja 15', () => {
		cofre.agregarItem(crear('arrow', 20));
		renderizar();
		abrirElCofre();

		teclear('Enter');
		const selector = screen.getByRole('textbox', { name: 'Amount' }) as HTMLInputElement;
		expect(selector.value).toBe('20');
		teclear('5');
		teclear('Enter');

		expect(cuantas('arrow')).toBe(5);
		expect(cofre.items[0].cantidad).toBe(15);
		expect(mensajes()[0]).toBe('You take from the wooden chest: 5 arrows.');
	});

	test('g con la pantalla abierta | pasa todo lo que entra, deja el resto y lo dice una sola vez', () => {
		// Más troncos de los que entran en el inventario.
		cofre.agregarItem(crear('log', Math.ceil((CARGA_MAXIMA * Stats.valor(jugador, 'pesoMaximo')) / 5)));
		cofre.agregarItem(crear('bread'));
		cofre.agregarItem(crear('stone', 20));
		renderizar();
		abrirElCofre();

		teclear('g');

		expect(cuantas('stone')).toBe(20);
		expect(cuantas('bread')).toBe(1);
		expect(cuantas('log')).toBeGreaterThan(0);
		expect(cofre.items.map((item) => item.id)).toEqual(['log']);
		expect(pantalla()).toBeInTheDocument();
		const avisos = mensajes().filter((mensaje) => !mensaje.startsWith('You take from the wooden chest'));
		expect(avisos).toHaveLength(1);
		expect(avisos[0]).toBe('You can\'t carry the rest.');
	});

	test('lo que no entra | está deshabilitado con el motivo', () => {
		// Al jugador le falta 1 kg para lo más que levanta y el cofre está lleno.
		const maximo = CARGA_MAXIMA * Stats.valor(jugador, 'pesoMaximo');
		agregarAlInventario(jugador, crear('stone', (maximo - 1) * 2));
		cofre.agregarItem(crear('log', 12));
		renderizar();
		abrirElCofre();

		const enElCofre = within(screen.getByRole('listbox', { name: 'Wooden chest (north)' })).getByRole('option');
		expect(enElCofre).toHaveAttribute('aria-disabled', 'true');
		expect(enElCofre).toHaveAttribute('title', 'You can\'t carry more.');
		const enElInventario = within(screen.getByRole('listbox', { name: 'You' })).getByRole('option');
		expect(enElInventario).toHaveAttribute('title', 'The wooden chest is full.');
	});

	test('un goblin que aparece mientras se pasan items | cierra la pantalla con su aviso', () => {
		cofre.agregarItem(crear('bread'));
		cofre.agregarItem(crear('stone'));
		const goblin = EntidadFactory.crearEntidad('goblin');
		tile(10, 6).actor = goblin;
		// Sabe dónde está el jugador: en su turno abre la puerta y el jugador lo ve.
		goblin.aiComp.estadoActual = 'combat';
		goblin.aiComp.ultimaPosicionVista = { ...jugador.posicion };
		renderizar();
		abrirElCofre();

		teclear('Enter');

		expect(tile(10, 7).terreno.id).toBe('open_door');
		expect(useStore.getState().ventana).toBeNull();
		expect(mensajes()[0]).toBe('You stop: you see a goblin.');
	});

});

describe('lo que se ve de un cofre (CTI-6)', () => {

	test('mirar un cofre cerrado con llave | dice que está cerrado y no nombra lo de adentro', () => {
		cofre.feature = EntidadFactory.obtenerDefinicion('locked_wooden_chest');
		cofre.agregarItem(crear('bread'));

		const descripcion = describirTile(cofre, jugador.visionComp, jugador);

		expect(descripcion).toContain('It\'s locked.');
		expect(descripcion.join(' ')).not.toContain('bread');
	});

	test('parado sobre un cofre | el sidebar no muestra lo de adentro', () => {
		tile(10, 10).actor = null;
		cofre.actor = jugador;
		cofre.agregarItem(crear('bread'));

		sincronizarSidebar();

		expect(useStore.getState().itemsAqui).toEqual([]);
	});

});
