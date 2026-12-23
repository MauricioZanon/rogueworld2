import { act, fireEvent, render, screen } from '@testing-library/react';
import React from 'react';
import { MemoryRouter, Route } from 'react-router-dom';
import Actor from '../../src/entidades/Actor';
import { Actividades } from '../../src/entidades/actividades/Actividades';
import Definiciones from '../../src/entidades/Definiciones';
import EntidadFactory from '../../src/entidades/EntidadFactory';
import { agregarAlInventario } from '../../src/entidades/inventario';
import Item from '../../src/entidades/Item';
import Mapa from '../../src/mapa/Mapa';
import { obtenerLocal } from '../../src/mapa/Posicion';
import Tile from '../../src/mapa/Tile';
import { IdEntidad } from '../../src/types/types';
import { useStore } from '../../src/store/store';
import { EventManager } from '../../src/utils/event-manager/eventManager';
import { Eventos } from '../../src/utils/eventos/Eventos';
import { calcularFOV } from '../../src/utils/FOV/FOV';
import RNG from '../../src/utils/RNG/RNG';
import { capturarTeclado, reiniciarTeclado } from '../../src/vistas/componentes/teclado';
import CapaDeVentanas from '../../src/vistas/gamescreen/components/CapaDeVentanas';
import SideBarVC from '../../src/vistas/gamescreen/components/SideBarVC';
import { craftear } from '../../src/vistas/gamescreen/controllers/accionesDelJugador';
import { seccionesDeLaAyuda } from '../../src/vistas/gamescreen/controllers/ayuda';
import { COMANDOS_DEL_MENU } from '../../src/vistas/gamescreen/controllers/menuDeAcciones';
import { recetasParaLaPantalla } from '../../src/vistas/gamescreen/controllers/controlCrafteo';
import { opcionesDelMenu } from '../../src/vistas/gamescreen/controllers/menuContextual';
import PlayerViewController from '../../src/vistas/gamescreen/controllers/PlayerViewController';
import { teclasDe } from '../../src/vistas/gamescreen/controllers/teclas';
import { describirActividad } from '../../src/vistas/gamescreen/utils/describirActividad';
import { escucharActividades } from '../../src/vistas/gamescreen/utils/mensajesDeActividades';
import { escucharDesarmados, mensajeDeDesarmar } from '../../src/vistas/gamescreen/utils/mensajesDeConstruccion';
import { escucharCrafteos } from '../../src/vistas/gamescreen/utils/mensajesDeCrafteo';
import { sincronizarSidebar } from '../../src/vistas/gamescreen/utils/sincronizarSidebar';
import { conTodoIluminado } from '../luzDePrueba';

conTodoIluminado();

/**
 * Construir y desarmar en la interfaz (spec `specs/archivo/23-construccion-y-muebles.md`, punto 6). En `z = 1`, todo pared salvo lo
 * excavado: el jugador está en (4, 4) y solo (3, 4) y (5, 4) quedan libres a su lado.
 */

function tile(x: number, y: number): Tile {
	return Mapa.obtenerTile(obtenerLocal({ x, y, z: 1 }));
}

function poner(x: number, y: number, terreno: string, feature: string | null = null): Tile {
	const elTile = tile(x, y);
	elTile.terreno = EntidadFactory.obtenerDefinicion(terreno as IdEntidad);
	elTile.feature = feature ? EntidadFactory.obtenerDefinicion(feature as IdEntidad) : null;
	return elTile;
}

/** Los ids de los items nuevos no están en `IDS_ENTIDADES`: el código no los usa directamente. */
function darle(id: string, cantidad = 1): Item {
	return agregarAlInventario(jugador, EntidadFactory.crearItem(id as IdEntidad, cantidad));
}

function materialesDelMuro(): void {
	darle('log', 3);
	darle('plant_fiber', 4);
	darle('stone_hammer');
}

let jugador: Actor;
let dejarDeEscuchar: (() => void)[];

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

function ultimoMensaje(): string | undefined {
	return useStore.getState().mensajesConsola[0]?.getMensaje().map((parte) => parte.texto).join('');
}

/** Como el game loop: avanza mientras el jugador tiene una actividad en curso (con un tope). */
function avanzarMientrasHaga(): void {
	for (let i = 0; i < 20000 && Actividades.enCurso(jugador); i++) {
		EventManager.avanzar({ pasosDeActividad: 20 });
	}
}

/** Elige el muro de madera en la pantalla de crafteo, abierta con `B`. */
function elegirElMuro(): void {
	teclear('B');
	fireEvent.click(screen.getByText('Wooden wall'));
}

beforeEach(() => {
	RNG.setSemilla('construir en la interfaz');
	Mapa.reiniciar();
	Eventos.reiniciar();
	for (let x = 0; x <= 8; x++) {
		for (let y = 0; y <= 8; y++) {
			poner(x, y, 'dirt_floor');
			tile(x, y).actor = null;
		}
	}
	[[3, 3], [4, 3], [5, 3], [3, 5], [4, 5], [5, 5]].forEach(([x, y]) => poner(x, y, 'dirt_wall'));
	EventManager.reiniciar();
	jugador = EntidadFactory.crearEntidad('player');
	jugador.inventarioComp.items.length = 0;
	tile(4, 4).actor = jugador;
	useStore.getState().usarComoPlayer(jugador);
	useStore.setState({ mirada: null, apuntado: null, accionPendiente: null, construccion: null, ventana: null, mensajesConsola: [] });
	calcularFOV(jugador);
	reiniciarTeclado();
	dejarDeEscuchar = [escucharCrafteos(), escucharActividades(), escucharDesarmados()];
	EventManager.avanzar();
});

afterEach(() => {
	dejarDeEscuchar.forEach((dejar) => dejar());
});

describe('los comandos (CONI-1, CONI-5)', () => {

	test('las teclas | B construye y está en la barra; D desarma; los dos en la ayuda, en Actions', () => {
		expect(teclasDe('construir')).toEqual(['B']);
		expect(teclasDe('desarmar')).toEqual(['D']);
		expect(COMANDOS_DEL_MENU).toContain('construir');
		const acciones = seccionesDeLaAyuda().find(({ titulo }) => titulo === 'Actions');
		expect(acciones.lineas).toContainEqual({ nombre: 'Build', teclas: ['B'] });
		expect(acciones.lineas).toContainEqual({ nombre: 'Take apart', teclas: ['D'] });
	});

	test('B | abre la pantalla de crafteo en Building', () => {
		renderizar();

		teclear('B');

		expect(useStore.getState().ventana).toEqual({ tipo: 'crafteo', categoria: 'construccion' });
		expect(screen.getByRole('tab', { selected: true }).textContent).toBe('Building');
		expect(screen.getByText('Wooden wall')).toBeTruthy();
	});

});

describe('el modo construir (CONI-2, CONI-3)', () => {

	test('el muro con dos lugares libres | entra con el cursor en el primero; Tab pasa al segundo; Enter lo construye ahí', () => {
		materialesDelMuro();
		renderizar();

		elegirElMuro();

		const construccion = useStore.getState().construccion;
		expect(useStore.getState().ventana).toBeNull();
		expect(construccion).toMatchObject({
			receta: 'wooden_wall',
			titulo: 'Building: wooden wall',
			simbolo: Definiciones.obtener('wooden_wall').renderComp.simbolo,
		});
		expect(construccion.lugares).toHaveLength(2);
		expect(construccion.lugares).toEqual(expect.arrayContaining([tile(3, 4).posicion, tile(5, 4).posicion]));
		expect(construccion.posicion).toEqual(construccion.lugares[0]);
		expect(construccion.motivo).toBeUndefined();

		teclear('Tab');
		const segundo = useStore.getState().construccion.posicion;
		expect(segundo).toEqual(construccion.lugares[1]);
		teclear('Enter');

		expect(useStore.getState().construccion).toBeNull();
		expect(jugador.actividad).toMatchObject({ id: 'craftear', receta: 'wooden_wall', origen: segundo });
		expect(describirActividad(jugador).nombre).toBe('Building a wooden wall');
		avanzarMientrasHaga();
		expect(Mapa.obtenerTile(segundo).terreno.id).toBe('wooden_wall');
		expect(ultimoMensaje()).toBe('You build a wooden wall.');
	});

	test('una tecla de movimiento hacia una pared | pone el cursor ahí con el motivo; repetirla lo dice y sigue en el modo', () => {
		materialesDelMuro();
		renderizar();
		elegirElMuro();

		teclear('k');

		expect(useStore.getState().construccion).toMatchObject({
			posicion: tile(4, 3).posicion, motivo: 'You can\'t build on the dirt wall.',
		});
		teclear('k');
		expect(ultimoMensaje()).toBe('You can\'t build on the dirt wall.');
		expect(useStore.getState().construccion).not.toBeNull();
		expect(jugador.actividad).toBeUndefined();
	});

	test('Escape | sale sin hacer nada', () => {
		materialesDelMuro();
		renderizar();
		elegirElMuro();

		teclear('Escape');

		expect(useStore.getState().construccion).toBeNull();
		expect(jugador.actividad).toBeUndefined();
		expect(useStore.getState().ventana).toBeNull();
	});

	test('con el mouse | pasar por un tile mueve el cursor y el clic construye ahí', () => {
		materialesDelMuro();
		renderizar();
		elegirElMuro();

		PlayerViewController.resolverPunteroSobre(tile(4, 5));
		expect(useStore.getState().construccion).toMatchObject({ posicion: tile(4, 5).posicion, motivo: 'You can\'t build on the dirt wall.' });
		PlayerViewController.resolverClick(tile(5, 4));

		expect(useStore.getState().construccion).toBeNull();
		expect(jugador.actividad).toMatchObject({ receta: 'wooden_wall', origen: tile(5, 4).posicion });
	});

	test('el clic derecho | sale del modo sin abrir el menú', () => {
		materialesDelMuro();
		renderizar();
		elegirElMuro();

		PlayerViewController.resolverClickDerecho(tile(5, 4), { x: 0, y: 0, ancho: 10, alto: 10 });

		expect(useStore.getState().construccion).toBeNull();
		expect(useStore.getState().ventana).toBeNull();
		expect(jugador.actividad).toBeUndefined();
	});

	test('un botón de la barra | sale del modo', () => {
		materialesDelMuro();
		renderizar();
		elegirElMuro();

		PlayerViewController.resolverBoton('construir');

		expect(useStore.getState().construccion).toBeNull();
		expect(useStore.getState().ventana).toBeNull();
	});

	test('sin los materiales | elegirlo dice qué falta y no entra en el modo', () => {
		craftear('wooden_wall');

		expect(useStore.getState().construccion).toBeNull();
		expect(ultimoMensaje()).toMatch(/^Missing: /);
		expect(ultimoMensaje()).toContain('3 logs');
	});

	test('si muere el jugador | sale del modo', () => {
		materialesDelMuro();
		craftear('wooden_wall');
		expect(useStore.getState().construccion).not.toBeNull();

		EventManager.terminarPartida();
		sincronizarSidebar();

		expect(useStore.getState().construccion).toBeNull();
	});

});

describe('el sidebar y el detalle (CONI-4, CONI-7)', () => {

	test('el panel | dice qué se construye, por qué no ahí y las teclas', () => {
		materialesDelMuro();
		craftear('wooden_wall');
		render(
			<MemoryRouter initialEntries={ ['/game screen'] }>
				<Route path="/game screen" component={ SideBarVC } />
			</MemoryRouter>
		);

		act(() => PlayerViewController.resolverPunteroSobre(tile(4, 3)));

		expect(screen.getByText('Building: wooden wall')).toBeTruthy();
		expect(screen.getByText('You can\'t build on the dirt wall.')).toBeTruthy();
		expect(screen.getByText(/Tab: next place · Enter \/ B: build · Esc: cancel/)).toBeTruthy();
	});

	test.each([
		['el muro', 'wooden_wall', ['Built on a free tile next to you.', 'Blocks the way and the view.', 'It can be taken apart.']],
		['la puerta', 'closed_door', ['A door: it opens and closes.']],
		['la cama', 'straw_bed', ['Sleeping on it rests you 50% faster.', 'It can be taken apart.']],
		['el horno', 'furnace', ['Gives light (radius 2).', expect.stringMatching(/^Needed nearby to make: piece of roasted meat, .*bread, .*willow tea, iron ingot, anvil/)]],
	])('el detalle de %s', (_caso, receta, lineas) => {
		const mostrada = recetasParaLaPantalla(jugador, { categoria: null, busqueda: '' }).find(({ id }) => id === receta);

		expect(mostrada.detalle).toEqual(expect.arrayContaining(lineas));
	});

});

describe('desarmar (CONI-5, CONI-6)', () => {

	test('D junto a una cama | empieza a desarmarla; al terminar, la consola dice qué devolvió', () => {
		poner(5, 4, 'dirt_floor', 'straw_bed');
		darle('stone_hammer');
		calcularFOV(jugador);
		renderizar();

		teclear('D');

		expect(jugador.actividad).toMatchObject({ id: 'desarmar' });
		expect(describirActividad(jugador).nombre).toBe('Taking apart the straw bed');
		avanzarMientrasHaga();
		expect(tile(5, 4).feature).toBeNull();
		expect(ultimoMensaje()).toMatch(/^You take apart the straw bed: /);
	});

	test('con dos cosas para desarmar | pide la dirección', () => {
		poner(5, 4, 'dirt_floor', 'straw_bed');
		poner(3, 4, 'dirt_floor', 'workbench');
		darle('stone_hammer');
		calcularFOV(jugador);
		renderizar();

		teclear('D');

		expect(useStore.getState().accionPendiente).toMatchObject({ accion: 'desarmar' });
		teclear('h');
		expect(jugador.actividad).toMatchObject({ id: 'desarmar', origen: tile(3, 4).posicion });
	});

	test('sin nada cerca | la consola lo dice', () => {
		renderizar();

		teclear('D');

		expect(ultimoMensaje()).toBe('There\'s nothing to take apart here.');
		expect(jugador.actividad).toBeUndefined();
	});

	test('el menú contextual | ofrece desarmar la cama, con la tecla', () => {
		poner(5, 4, 'dirt_floor', 'straw_bed');
		darle('stone_hammer');
		calcularFOV(jugador);

		expect(opcionesDelMenu(tile(5, 4).posicion)).toContainEqual(expect.objectContaining({
			id: 'desarmar', texto: 'Take apart the straw bed', teclas: ['D'],
		}));
	});

	test('el mensaje | dice lo que no entró', () => {
		const tronco = EntidadFactory.crearItem('log' as IdEntidad, 2);
		const piedra = EntidadFactory.crearItem('stone' as IdEntidad);

		expect(mensajeDeDesarmar(Definiciones.obtener('furnace'), [tronco], [piedra]))
			.toBe('You take apart the furnace: 2 logs. You can\'t carry a stone: it\'s on the ground.');
	});

});
