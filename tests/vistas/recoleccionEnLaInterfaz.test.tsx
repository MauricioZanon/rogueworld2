import { fireEvent, render } from '@testing-library/react';
import React from 'react';
import { MemoryRouter, Route } from 'react-router-dom';
import Actor from '../../src/entidades/Actor';
import { Actividades } from '../../src/entidades/actividades/Actividades';
import Entidad from '../../src/entidades/Entidad';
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
import { COMANDOS_DEL_MENU, motivosDelMenuDeAcciones } from '../../src/vistas/gamescreen/controllers/menuDeAcciones';
import { opcionesDelMenu } from '../../src/vistas/gamescreen/controllers/menuContextual';
import PlayerViewController from '../../src/vistas/gamescreen/controllers/PlayerViewController';
import { teclasDe } from '../../src/vistas/gamescreen/controllers/teclas';
import { actividadParaElSidebar } from '../../src/vistas/gamescreen/utils/describirActividad';
import { describirItem } from '../../src/vistas/gamescreen/utils/describirItem';
import { vistaDelPersonaje } from '../../src/vistas/gamescreen/utils/describirPersonaje';
import { escucharActividades } from '../../src/vistas/gamescreen/utils/mensajesDeActividades';
import { escucharRecolecciones, mensajeDeRecoleccion } from '../../src/vistas/gamescreen/utils/mensajesDeRecoleccion';
import { conTodoIluminado } from '../luzDePrueba';

conTodoIluminado();

/** La recolección en la interfaz (spec `specs/archivo/herramientas-y-recoleccion.md`, punto 4). En `z = 1`, todo pared salvo lo excavado. */

function tile(x: number, y: number): Tile {
	return Mapa.obtenerTile(obtenerLocal({ x, y, z: 1 }));
}

function poner(x: number, y: number, terreno: IdEntidad, feature: IdEntidad | null = null): Tile {
	const elTile = tile(x, y);
	elTile.terreno = EntidadFactory.obtenerDefinicion(terreno);
	elTile.feature = feature ? EntidadFactory.obtenerDefinicion(feature) : null;
	return elTile;
}

function darle(id: IdEntidad, cantidad = 1): Item {
	return agregarAlInventario(jugador, EntidadFactory.crearItem(id, cantidad));
}

function crearItem(id: IdEntidad, cantidad = 1): Item {
	return EntidadFactory.crearItem(id, cantidad);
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
	const numpad = /^Numpad\d$/.test(tecla);
	fireEvent.keyDown(window, { key: numpad ? tecla.slice(-1) : tecla, code: numpad ? tecla : '', shiftKey: tecla.length === 1 && tecla !== tecla.toLowerCase() });
}

function ultimoMensaje(): string | undefined {
	return useStore.getState().mensajesConsola[0]?.getMensaje().map((parte) => parte.texto).join('');
}

function mensajes(): string[] {
	return useStore.getState().mensajesConsola.map((mensaje) => mensaje.getMensaje().map((parte) => parte.texto).join(''));
}

/** Como el game loop: avanza mientras el jugador tiene una actividad en curso (con un tope). */
function avanzarMientrasHaga(): void {
	for (let i = 0; i < 5000 && Actividades.enCurso(jugador); i++) {
		EventManager.avanzar({ pasosDeActividad: 20 });
	}
}

beforeEach(() => {
	RNG.setSemilla('recolectar en la interfaz');
	Mapa.reiniciar();
	Eventos.reiniciar();
	for (let x = 0; x <= 8; x++) {
		for (let y = 0; y <= 8; y++) {
			poner(x, y, 'piso_tierra');
			tile(x, y).actor = null;
		}
	}
	EventManager.reiniciar();
	jugador = EntidadFactory.crearEntidad('jugador');
	jugador.inventarioComp.items.length = 0;
	tile(4, 4).actor = jugador;
	useStore.getState().usarComoPlayer(jugador);
	useStore.setState({ mirada: null, accionPendiente: null, ventana: null, mensajesConsola: [] });
	calcularFOV(jugador);
	reiniciarTeclado();
	dejarDeEscuchar = [escucharRecolecciones(), escucharActividades()];
	EventManager.avanzar();
});

afterEach(() => {
	dejarDeEscuchar.forEach((dejar) => dejar());
});

describe('el comando recolectar (RECI-1)', () => {

	test('la tecla | es G, y está en la barra', () => {
		expect(teclasDe('recolectar')).toEqual(['G']);
		expect(COMANDOS_DEL_MENU).toContain('recolectar');
	});

	test('un único árbol al lado, con un hacha | G empieza a talar', () => {
		renderizar();
		darle('hacha');
		const arbol = poner(5, 4, 'arbol');

		teclear('G');

		expect(jugador.actividad).toMatchObject({ id: 'recolectar', recurso: 'arbol', origen: { ...arbol.posicion } });
	});

	test('un árbol y un arbusto al lado | pide la dirección; la elegida empieza', () => {
		renderizar();
		darle('hacha');
		poner(5, 4, 'arbol');
		const arbusto = poner(3, 4, 'piso_pasto', 'arbusto_bayas');

		teclear('G');
		expect(useStore.getState().accionPendiente).toMatchObject({ accion: 'recolectar' });
		expect(jugador.actividad).toBeUndefined();

		teclear('h');

		expect(useStore.getState().accionPendiente).toBeNull();
		expect(jugador.actividad).toMatchObject({ recurso: 'arbusto_bayas', origen: { ...arbusto.posicion } });
	});

	test('con ramas bajo los pies y un árbol al lado | la tecla de esperar elige el propio tile', () => {
		renderizar();
		darle('hacha');
		poner(5, 4, 'arbol');
		poner(4, 4, 'piso_tierra', 'ramas_caidas');

		teclear('G');
		teclear('s');

		expect(jugador.actividad).toMatchObject({ recurso: 'ramas_caidas' });
	});

	test('sin recursos cerca | la consola lo dice, sin empezar nada, y el botón está deshabilitado con el motivo', () => {
		renderizar();

		teclear('G');

		expect(ultimoMensaje()).toBe('There\'s nothing to gather here.');
		expect(jugador.actividad).toBeUndefined();
		expect(motivosDelMenuDeAcciones().recolectar).toBe('There\'s nothing to gather here.');
	});

	test('solo un árbol, sin hacha | el motivo de ese árbol', () => {
		renderizar();
		poner(5, 4, 'arbol');

		teclear('G');

		expect(ultimoMensaje()).toBe('You need something to chop with, like an axe.');
		expect(motivosDelMenuDeAcciones().recolectar).toBe('You need something to chop with, like an axe.');
	});

	test('con algo para recolectar | el botón está habilitado', () => {
		poner(5, 4, 'piso_tierra', 'ramas_caidas');

		expect(motivosDelMenuDeAcciones().recolectar).toBeUndefined();
	});

});

describe('el menú contextual (RECI-2)', () => {

	test('un árbol | ofrece talarlo, con la tecla G', () => {
		darle('hacha');
		const arbol = poner(5, 4, 'arbol');

		const opcion = opcionesDelMenu(arbol.posicion).find((posible) => posible.id === 'recolectar');

		expect(opcion).toMatchObject({ texto: 'Chop down the tree', teclas: ['G'], motivo: undefined });
	});

	test('sin hacha | la opción está deshabilitada con el motivo', () => {
		const arbol = poner(5, 4, 'arbol');

		const opcion = opcionesDelMenu(arbol.posicion).find((posible) => posible.id === 'recolectar');

		expect(opcion.motivo).toBe('You need something to chop with, like an axe.');
	});

});

describe('el panel y la consola (RECI-3, RECI-4)', () => {

	test('talando | el panel dice qué hace', () => {
		darle('hacha');
		poner(5, 4, 'arbol');
		PlayerViewController.resolverBoton('recolectar');

		expect(actividadParaElSidebar(jugador).nombre).toBe('Chopping down the tree');
	});

	test('ver un goblin | la consola dice qué dejó de hacer y por qué', () => {
		darle('hacha');
		poner(5, 4, 'arbol');
		PlayerViewController.resolverBoton('recolectar');
		EventManager.avanzar({ pasosDeActividad: 5 });
		const goblin: Entidad = EntidadFactory.crearEntidad('goblin');
		EventManager.quitar(goblin);
		tile(7, 7).actor = goblin;
		EventManager.avanzar({ pasosDeActividad: 5 });

		expect(mensajes()).toContain('You stop chopping down the tree: you see a goblin.');
		expect(actividadParaElSidebar(jugador).nombre).toBe('Chop down the tree');
	});

	test('al terminar de talar | la consola dice qué consiguió', () => {
		darle('hacha');
		poner(5, 4, 'arbol');
		PlayerViewController.resolverBoton('recolectar');

		avanzarMientrasHaga();

		expect(ultimoMensaje()).toMatch(/^You chop down the tree: \d logs and \d branches\.$/);
	});

	test.each([
		['con lo obtenido', [crearItem('tronco', 3), crearItem('rama', 2)], [], 'You chop down the tree: 3 logs and 2 branches.'],
		['con una sola cosa', [crearItem('tronco', 1)], [], 'You chop down the tree: a log.'],
		['con algo en el suelo', [crearItem('rama', 2)], [crearItem('tronco', 1)], 'You chop down the tree: 2 branches. You can\'t carry a log: it\'s on the ground.'],
		['sin nada', [], [], 'You chop down the tree.'],
	])('el mensaje %s', (_caso, obtenidos, enElSuelo, esperado) => {
		const recoleccion = EntidadFactory.obtenerDefinicion('arbol').recoleccion;

		expect(mensajeDeRecoleccion(recoleccion, obtenidos, enElSuelo)).toBe(esperado);
	});

	test('lo que recolectan los demás | no va a la consola', () => {
		const goblin: Entidad = EntidadFactory.crearEntidad('goblin');
		Eventos.emitir('recolectar', {
			actor: goblin, tile: tile(1, 1), recoleccion: EntidadFactory.obtenerDefinicion('arbol').recoleccion, obtenidos: [], enElSuelo: [],
		});

		expect(mensajes()).toEqual([]);
	});

});

describe('las descripciones (RECI-5)', () => {

	test('el hacha | dice sus cualidades de herramienta', () => {
		expect(describirItem(crearItem('hacha'))).toContain('Tool: chop 2, cut 1.');
	});

	test('un item sin cualidades | no dice nada de herramientas', () => {
		expect(describirItem(crearItem('pan')).some((linea) => linea.startsWith('Tool:'))).toBe(false);
	});

	test('la pantalla del personaje | muestra el ritmo de recolección y la skill', () => {
		const lineas = vistaDelPersonaje(jugador);

		expect(lineas.find((linea) => linea.id === 'ritmoDeRecoleccion')).toMatchObject({ grupo: 'Other', texto: 'Gathering speed 100' });
		expect(lineas.find((linea) => linea.id === 'skill:recoleccion')).toMatchObject({ grupo: 'Skills' });
	});

});
