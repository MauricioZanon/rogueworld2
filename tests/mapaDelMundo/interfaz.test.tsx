import { act, fireEvent, render, screen, within } from '@testing-library/react';
import React from 'react';
import { MemoryRouter, Route } from 'react-router-dom';
import { Actividades } from '../../src/entidades/actividades/Actividades';
import Actor from '../../src/entidades/Actor';
import EntidadFactory from '../../src/entidades/EntidadFactory';
import { notaEn } from '../../src/entidades/mapaDelMundo/notas';
import { presentacionDe } from '../../src/entidades/mapaDelMundo/variantes';
import { locacionDelRumor } from '../../src/entidades/rumores';
import { RegistroDeBiomas } from '../../src/mapa/biomas/RegistroDeBiomas';
import Mapa from '../../src/mapa/Mapa';
import { obtenerGlobal, obtenerLocal } from '../../src/mapa/Posicion';
import Tile from '../../src/mapa/Tile';
import { useStore } from '../../src/store/store';
import { IdEntidad } from '../../src/types/types';
import { EventManager } from '../../src/utils/event-manager/eventManager';
import { Eventos } from '../../src/utils/eventos/Eventos';
import { calcularFOV } from '../../src/utils/FOV/FOV';
import RNG from '../../src/utils/RNG/RNG';
import { Tiempo } from '../../src/utils/tiempo/Tiempo';
import { capturarTeclado, reiniciarTeclado } from '../../src/vistas/componentes/teclado';
import VentanaAcciones from '../../src/vistas/gamescreen/components/VentanaAcciones';
import CapaDeVentanas from '../../src/vistas/gamescreen/components/CapaDeVentanas';
import { COMANDOS_DEL_MENU, motivosDelMenuDeAcciones } from '../../src/vistas/gamescreen/controllers/menuDeAcciones';
import { ANCHO_DEL_MAPA, ALTO_DEL_MAPA, SIMBOLO_DEL_SUBSUELO } from '../../src/vistas/gamescreen/controllers/controlMapa';
import { seccionesDeLaAyuda } from '../../src/vistas/gamescreen/controllers/ayuda';
import PlayerViewController from '../../src/vistas/gamescreen/controllers/PlayerViewController';
import { teclasDe } from '../../src/vistas/gamescreen/controllers/teclas';
import { conTodoIluminado } from '../luzDePrueba';
import { MemoriaDeTiles } from '../../src/entidades/vision/memoria';

conTodoIluminado();

/**
 * La interfaz del mapa del mundo (spec `specs/archivo/33-mapa-del-mundo.md`, punto 5). En `z = 1`, un pasillo recordado en `y = 0` de `x = 0`
 * a `x = 145` (los chunks 0,0 a 5,0); el jugador en (2, 0).
 */

function tile(x: number, y: number, z = 1): Tile {
	return Mapa.obtenerTile(obtenerLocal({ x, y, z }));
}

function poner(x: number, y: number, terreno: IdEntidad): Tile {
	const elTile = tile(x, y);
	elTile.terreno = EntidadFactory.obtenerDefinicion(terreno);
	jugador.visionComp.memoria.set(elTile, '.');
	return elTile;
}

function renderizar(): HTMLElement {
	capturarTeclado((evento) => PlayerViewController.resolverKeyDown(evento, jest.fn()), { alFondo: true });
	const { container } = render(
		<MemoryRouter initialEntries={ ['/game screen'] }>
			<Route path="/game screen" component={ CapaDeVentanas } />
		</MemoryRouter>
	);
	return container;
}

function teclear(tecla: string): void {
	act(() => {
		fireEvent.keyDown(window, { key: tecla, code: '', shiftKey: tecla.length === 1 && tecla !== tecla.toLowerCase() });
	});
}

function abrirMapa(): HTMLElement {
	const container = renderizar();
	teclear('M');
	return container;
}

function celda(container: HTMLElement, cx: number, cy: number): HTMLElement {
	return container.querySelector(`[data-chunk="${ cx },${ cy }"]`);
}

function descripcion(): HTMLElement {
	return screen.getByTestId('mapa-descripcion');
}

function mensajes(): string[] {
	return useStore.getState().mensajesConsola.map((mensaje) => mensaje.getMensaje().map((parte) => parte.texto).join(''));
}

let jugador: Actor;

beforeEach(() => {
	RNG.setSemilla('mapa en la interfaz');
	Mapa.reiniciar();
	Eventos.reiniciar();
	EventManager.reiniciar();
	Tiempo.reiniciar();
	jugador = EntidadFactory.crearEntidad('player');
	jugador.visionComp.memoria = new MemoriaDeTiles();
	for (let x = 0; x <= 145; x++) poner(x, 0, 'dirt_floor');
	tile(2, 0).actor = jugador;
	useStore.getState().usarComoPlayer(jugador);
	useStore.setState({ mirada: null, apuntado: null, accionPendiente: null, construccion: null, ventana: null, mensajesConsola: [] });
	calcularFOV(jugador);
	reiniciarTeclado();
	EventManager.avanzar();
});

afterAll(() => Tiempo.reiniciar());

describe('el comando (MAPI-1, MAPI-7)', () => {

	test('M abre el mapa; Escape lo cierra', () => {
		renderizar();

		teclear('M');
		expect(useStore.getState().ventana).toEqual({ tipo: 'mapa' });
		expect(screen.getByRole('dialog')).toHaveAccessibleName('World map');

		teclear('Escape');
		expect(useStore.getState().ventana).toBeNull();
	});

	test('está en el menú de acciones con su tecla, y en la ayuda', () => {
		expect(teclasDe('mapa')).toEqual(['M']);
		expect(COMANDOS_DEL_MENU).toContain('mapa');
		render(<VentanaAcciones />);
		fireEvent.click(screen.getByRole('option', { name: /^Map/ }));
		expect(useStore.getState().ventana).toEqual({ tipo: 'mapa' });
		expect(seccionesDeLaAyuda().flatMap(({ lineas }) => lineas.map(({ nombre }) => nombre))).toContain('Map');
	});

	test('con la partida terminada | se abre igual', () => {
		EventManager.terminarPartida();

		expect(motivosDelMenuDeAcciones().mapa).toBeUndefined();
		expect(motivosDelMenuDeAcciones().esperar).toBeDefined();
	});

});

describe('la grilla (MAPI-2)', () => {

	test('tiene el tamaño del mapa y el jugador en el centro', () => {
		const container = abrirMapa();

		expect(container.querySelectorAll('.mapa-celda')).toHaveLength(ANCHO_DEL_MAPA * ALTO_DEL_MAPA);
		expect(celda(container, 0, 0)).toHaveTextContent('@');
		expect(celda(container, 0, 0)).toHaveClass('cursor');
	});

	test('bajo tierra | los explorados con el símbolo del subsuelo, los demás en blanco', () => {
		const container = abrirMapa();

		expect(celda(container, 3, 0)).toHaveTextContent(SIMBOLO_DEL_SUBSUELO);
		expect(celda(container, 3, 1).textContent.trim()).toBe('');
	});

	test('en la superficie | los explorados con el símbolo y el color de su bioma', () => {
		jugador.visionComp.memoria.set(tile(30, 0, 0), '.');
		Mapa.obtenerTile(jugador.posicion).actor = null;
		const arriba = Mapa.buscarTileLibreCercano(obtenerLocal({ x: 2, y: 0, z: 0 }));
		arriba.actor = jugador;
		const container = abrirMapa();

		const bioma = RegistroDeBiomas.todos().find(({ mapa }) => mapa.simbolo === celda(container, 1, 0).textContent);
		expect(bioma).toBeDefined();
		expect(celda(container, 1, 0)).toHaveStyle({ color: bioma.mapa.color });
	});

	test('una locación visitada con su letra y una de oídas con ?; la leyenda los nombra', () => {
		jugador.visionComp.memoria.set(tile(12, 112, 0), '.');
		jugador.rumores = [{ rx: 0, ry: -1 }];
		const container = abrirMapa();

		expect(celda(container, 0, 4)).toHaveTextContent('D');
		expect(celda(container, 0, -4)).toHaveTextContent('?');
		const leyenda = screen.getByTestId('mapa-leyenda');
		expect(leyenda).toHaveTextContent('@ you');
		expect(leyenda).toHaveTextContent('D old dungeon');
		expect(leyenda).toHaveTextContent('? heard of');
	});

});

describe('el cursor y la descripción (MAPI-3)', () => {

	test('al abrir | describe el chunk del jugador', () => {
		abrirMapa();

		expect(descripcion()).toHaveTextContent('Underground');
		expect(descripcion()).toHaveTextContent('You are here.');
	});

	test('las flechas | mueven el cursor y cambian la descripción', () => {
		const container = abrirMapa();

		teclear('ArrowRight');
		teclear('ArrowRight');

		expect(celda(container, 2, 0)).toHaveClass('cursor');
		expect(descripcion()).toHaveTextContent(/About \d+ tiles to the east\./);

		teclear('ArrowDown');
		expect(descripcion()).toHaveTextContent('Unexplored');
		expect(descripcion()).toHaveTextContent('You haven\'t been there.');
	});

	test('pasar el mouse por una celda | mueve el cursor', () => {
		const container = abrirMapa();

		fireEvent.mouseEnter(celda(container, 4, 0));

		expect(celda(container, 4, 0)).toHaveClass('cursor');
	});

	test('el cursor que sale de la vista | la corre', () => {
		const container = abrirMapa();
		const mitad = Math.floor(ANCHO_DEL_MAPA / 2);
		expect(celda(container, mitad + 1, 0)).toBeNull();

		for (let i = 0; i <= mitad; i++) teclear('ArrowRight');

		expect(celda(container, mitad + 1, 0)).toHaveClass('cursor');
	});

	test('los botones para correr la vista y volver al jugador', () => {
		const container = abrirMapa();

		fireEvent.click(screen.getByRole('button', { name: /▶/ }));
		expect(celda(container, -Math.floor(ANCHO_DEL_MAPA / 2), 0)).toBeNull();

		fireEvent.click(screen.getByRole('button', { name: /Center on you/ }));
		expect(celda(container, 0, 0)).toHaveClass('cursor');
	});

});

describe('viajar (MAPI-4)', () => {

	test('Enter en un chunk explorado lejano | cierra la ventana y empieza a viajar', () => {
		abrirMapa();
		for (let i = 0; i < 5; i++) teclear('ArrowRight');

		teclear('Enter');

		expect(useStore.getState().ventana).toBeNull();
		expect(jugador.actividad?.id).toBe('viajar');
		expect(Actividades.enCurso(jugador)).toBe(true);
	});

	test('el clic en una celda | viaja hasta ahí', () => {
		const container = abrirMapa();

		fireEvent.click(celda(container, 4, 0));

		expect(jugador.actividad?.id).toBe('viajar');
	});

	test('en un chunk no explorado | el botón está deshabilitado con el motivo y la ventana sigue abierta', () => {
		const container = abrirMapa();
		fireEvent.mouseEnter(celda(container, 3, 2));

		expect(screen.getByRole('button', { name: /Travel here/ })).toBeDisabled();
		expect(screen.getByRole('button', { name: /Travel here/ })).toHaveAttribute('title', 'You haven\'t been there.');

		teclear('Enter');
		expect(useStore.getState().ventana).toEqual({ tipo: 'mapa' });
		expect(jugador.actividad).toBeUndefined();
	});

	test('el clic derecho en una celda | mueve el cursor sin viajar', () => {
		const container = abrirMapa();

		fireEvent.contextMenu(celda(container, 4, 0));

		expect(celda(container, 4, 0)).toHaveClass('cursor');
		expect(jugador.actividad).toBeUndefined();
	});

});

describe('las notas (MAPI-5)', () => {

	test('N, letras y Enter | la guardan y la grilla muestra !', () => {
		const container = abrirMapa();
		teclear('ArrowRight');
		teclear('ArrowRight');

		teclear('N');
		'Wolf den'.split('').forEach(teclear);
		teclear('Enter');

		expect(notaEn(jugador, { cx: 2, cy: 0, cz: 1 })).toBe('Wolf den');
		expect(celda(container, 2, 0)).toHaveTextContent('!');
		expect(descripcion()).toHaveTextContent('Note: Wolf den');
		expect(screen.getByTestId('mapa-leyenda')).toHaveTextContent('! note');
	});

	test('Escape mientras escribe | cancela sin cerrar la ventana', () => {
		abrirMapa();

		teclear('N');
		teclear('a');
		teclear('Escape');

		expect(useStore.getState().ventana).toEqual({ tipo: 'mapa' });
		expect(notaEn(jugador, { cx: 0, cy: 0, cz: 1 })).toBeNull();
	});

	test('con el mouse: Add a note, escribir y Save; Delete the note la borra', () => {
		abrirMapa();

		fireEvent.click(screen.getByRole('button', { name: /Add a note/ }));
		teclear('X');
		fireEvent.click(screen.getByRole('button', { name: /Save/ }));
		expect(notaEn(jugador, { cx: 0, cy: 0, cz: 1 })).toBe('X');
		expect(screen.getByRole('button', { name: /Edit the note/ })).toBeInTheDocument();

		fireEvent.click(screen.getByRole('button', { name: /Delete the note/ }));
		expect(notaEn(jugador, { cx: 0, cy: 0, cz: 1 })).toBeNull();
	});

	test('el mouse mientras escribe | no mueve el cursor ni viaja: la nota queda en el chunk elegido', () => {
		const container = abrirMapa();
		teclear('ArrowRight');

		teclear('N');
		teclear('X');
		fireEvent.mouseEnter(celda(container, 4, 0));
		fireEvent.contextMenu(celda(container, 4, 0));
		fireEvent.click(celda(container, 4, 0));
		teclear('Enter');

		expect(celda(container, 1, 0)).toHaveClass('cursor');
		expect(notaEn(jugador, { cx: 1, cy: 0, cz: 1 })).toBe('X');
		expect(notaEn(jugador, { cx: 4, cy: 0, cz: 1 })).toBeNull();
		expect(jugador.actividad).toBeUndefined();
	});

	test('la tecla Delete | borra la nota', () => {
		abrirMapa();
		teclear('N');
		teclear('X');
		teclear('Enter');

		teclear('Delete');

		expect(notaEn(jugador, { cx: 0, cy: 0, cz: 1 })).toBeNull();
	});

});

describe('el rumor en la conversación (MAPI-6)', () => {

	test('Any news? | agrega el rumor y lo avisa una vez', () => {
		poner(3, 1, 'dirt_floor');
		const mercader = EntidadFactory.crearEntidad('merchant', { nombre: 'Aldric' });
		EventManager.quitar(mercader);
		tile(3, 1).actor = mercader;
		calcularFOV(jugador);
		renderizar();
		act(() => PlayerViewController.resolverClick(tile(3, 1)));
		const locacion = locacionDelRumor(mercader);

		fireEvent.click(within(screen.getByRole('dialog')).getByRole('option', { name: /Any news/ }));
		fireEvent.click(within(screen.getByRole('dialog')).getByRole('option', { name: /Any news/ }));

		expect(jugador.rumores).toEqual([locacion.region]);
		expect(mensajes().filter((texto) => texto === `You mark the ${ presentacionDe(locacion, jugador).nombre } on your map.`)).toHaveLength(1);
		expect(obtenerGlobal(locacion.centro)).toBeDefined();
	});

});
