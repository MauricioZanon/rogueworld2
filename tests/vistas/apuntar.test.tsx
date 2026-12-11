import { act, fireEvent, render, screen, within } from '@testing-library/react';
import React from 'react';
import { MemoryRouter, Route } from 'react-router-dom';
import { accionPorDefecto, accionesPosibles, buscarAccion } from '../../src/entidades/acciones/accionesPosibles';
import Actor from '../../src/entidades/Actor';
import { chanceADistancia, ataqueParaApuntar } from '../../src/entidades/distancia';
import EntidadFactory from '../../src/entidades/EntidadFactory';
import { ponerEquipo } from '../../src/entidades/equipo';
import { agregarAlInventario } from '../../src/entidades/inventario';
import Item from '../../src/entidades/Item';
import { Stats } from '../../src/entidades/stats/stats';
import Mapa from '../../src/mapa/Mapa';
import { obtenerLocal, sonIguales } from '../../src/mapa/Posicion';
import Tile from '../../src/mapa/Tile';
import { useStore } from '../../src/store/store';
import { IdEntidad } from '../../src/types/types';
import { EventManager } from '../../src/utils/event-manager/eventManager';
import { Eventos } from '../../src/utils/eventos/Eventos';
import { calcularFOV } from '../../src/utils/FOV/FOV';
import RNG from '../../src/utils/RNG/RNG';
import { capturarTeclado, reiniciarTeclado } from '../../src/vistas/componentes/teclado';
import CapaDeVentanas from '../../src/vistas/gamescreen/components/CapaDeVentanas';
import { olvidarObjetivo } from '../../src/vistas/gamescreen/controllers/apuntar';
import PlayerViewController from '../../src/vistas/gamescreen/controllers/PlayerViewController';
import { TECLAS_POR_DEFECTO, usarTeclas } from '../../src/vistas/gamescreen/controllers/teclas';
import { conTodoIluminado } from '../luzDePrueba';

conTodoIluminado();

/** Las acciones a distancia y el modo apuntar (spec `specs/archivo/ataques-a-distancia.md`, punto 3). */

function tile(x: number, y: number): Tile {
	return Mapa.obtenerTile(obtenerLocal({ x, y, z: 1 }));
}

function darle(id: string, cantidad = 1): Item {
	return agregarAlInventario(jugador, EntidadFactory.crearItem(id as IdEntidad, cantidad));
}

/** Un goblin que aguanta varios golpes. */
function goblinEn(x: number, y: number): Actor {
	const goblin = EntidadFactory.crearEntidad('goblin');
	Stats.agregarModificador(goblin, { fuente: 'test', nombre: 'test', stat: 'CON', tipo: 'suma', valor: 40 });
	goblin.statsComp.salud.actual = Stats.valor(goblin, 'saludMaxima');
	tile(x, y).actor = goblin;
	return goblin;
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

function cursorEn(t: Tile): boolean {
	return sonIguales(useStore.getState().apuntado.posicion, t.posicion);
}

const PUNTO = { x: 10, y: 10, ancho: 800, alto: 600 };

let jugador: Actor;
let flechas: Item;

beforeEach(() => {
	RNG.setSemilla('apuntar');
	Mapa.reiniciar();
	for (let x = 0; x <= 12; x++) {
		for (let y = 0; y <= 6; y++) {
			tile(x, y).terreno = EntidadFactory.obtenerDefinicion('piso_tierra');
			tile(x, y).actor = null;
		}
	}
	EventManager.reiniciar();
	Eventos.reiniciar();
	jugador = EntidadFactory.crearEntidad('jugador');
	tile(1, 1).actor = jugador;
	ponerEquipo(jugador, EntidadFactory.crearItem('arco_corto'));
	flechas = darle('flecha', 10);
	useStore.getState().usarComoPlayer(jugador);
	useStore.setState({ mirada: null, apuntado: null, accionPendiente: null, ventana: null, mensajesConsola: [], partidaTerminada: false });
	reiniciarTeclado();
	usarTeclas(TECLAS_POR_DEFECTO);
	olvidarObjetivo();
});

describe('accionesPosibles a distancia (APU-1)', () => {

	test('con el arco y un goblin a 5 tiles | disparar es la acción por defecto, con la chance', () => {
		const goblin = goblinEn(6, 1);
		calcularFOV(jugador);
		const chance = Math.round(chanceADistancia(jugador, tile(6, 1), ataqueParaApuntar(jugador)) * 100);

		const accion = accionPorDefecto(accionesPosibles(jugador, tile(6, 1)));

		expect(accion).toEqual({ id: 'disparar', texto: `Shoot the goblin (${ chance }%)` });
		expect(goblin).toBeDefined();
	});

	test('sin el arco | no hay disparar y la acción por defecto es caminar', () => {
		goblinEn(6, 1);
		jugador.inventarioComp.equipo = {};
		calcularFOV(jugador);

		const acciones = accionesPosibles(jugador, tile(6, 1));

		expect(acciones.map((accion) => accion.id)).not.toContain('disparar');
		expect(accionPorDefecto(acciones).id).toBe('caminar');
	});

	test('un goblin adyacente | la acción por defecto es atacar y disparar está después', () => {
		goblinEn(2, 1);
		calcularFOV(jugador);

		const ids = accionesPosibles(jugador, tile(2, 1)).map((accion) => accion.id);

		expect(ids[0]).toBe('atacar');
		expect(ids.indexOf('disparar')).toBeGreaterThan(0);
	});

	test('arrojar | con el texto y, sin nada para arrojar, con el motivo', () => {
		goblinEn(4, 3);
		calcularFOV(jugador);

		expect(buscarAccion(jugador, tile(4, 3), 'arrojar')).toEqual({ id: 'arrojar', texto: 'Throw something at the goblin…' });

		jugador.inventarioComp.items.splice(0);

		expect(buscarAccion(jugador, tile(4, 3), 'arrojar').motivo).toBe('You have nothing to throw.');
	});

	test('buscarAccion de disparar sin la acción | por qué no', () => {
		calcularFOV(jugador);

		expect(buscarAccion(jugador, tile(3, 3), 'disparar').motivo).toBe('There\'s nobody there.');

		jugador.inventarioComp.equipo = {};

		expect(buscarAccion(jugador, tile(3, 3), 'disparar').motivo).toBe('You aren\'t holding a ranged weapon.');
	});

});

describe('el modo apuntar con el teclado (APU-2, APU-3, APU-4)', () => {

	let cerca: Actor;
	let lejos: Actor;

	beforeEach(() => {
		cerca = goblinEn(4, 3);
		lejos = goblinEn(6, 1);
		calcularFOV(jugador);
		renderizar();
	});

	test('f | el cursor en el más cercano; Tab pasa al otro y vuelve', () => {
		teclear('f');

		expect(useStore.getState().apuntado.tipo).toBe('disparar');
		expect(cursorEn(tile(4, 3))).toBe(true);

		teclear('Tab');
		expect(cursorEn(tile(6, 1))).toBe(true);

		teclear('Tab');
		expect(cursorEn(tile(4, 3))).toBe(true);
	});

	test('f sobre el objetivo | dispara, sale del modo y la próxima vez empieza en él', () => {
		teclear('f');
		teclear('Tab');
		const saludAntes = lejos.statsComp.salud.actual;

		teclear('f');

		expect(useStore.getState().apuntado).toBeNull();
		expect(flechas.cantidad).toBe(9);
		expect(tile(6, 1).itemDeArriba.idDefinicion).toBe('flecha');
		expect(lejos.statsComp.salud.actual).toBeLessThanOrEqual(saludAntes);

		teclear('f');

		expect(cursorEn(tile(6, 1))).toBe(true);
		expect(cerca).toBeDefined();
	});

	test('el modo | tiene la trayectoria, el título, el objetivo y la chance', () => {
		teclear('f');
		teclear('Tab');

		const apuntado = useStore.getState().apuntado;

		expect(apuntado.trayectoria).toHaveLength(5);
		expect(sonIguales(apuntado.trayectoria[4], tile(6, 1).posicion)).toBe(true);
		expect(apuntado.titulo).toBe('Shooting: short bow (10 arrows)');
		expect(apuntado.descripcion[0]).toMatch(/goblin/i);
		expect(apuntado.chance).toMatch(/^\d+% to hit$/);
		expect(apuntado.motivo).toBeUndefined();
		expect(apuntado.alcance).toBe(8);
	});

	test('las teclas de movimiento | mueven el cursor', () => {
		teclear('f');
		teclear('l');

		expect(cursorEn(tile(5, 3))).toBe(true);
		expect(useStore.getState().apuntado.motivo).toBe('There\'s nobody there.');
	});

	test('f sin arco | no entra en el modo y dice por qué', () => {
		jugador.inventarioComp.equipo = {};

		teclear('f');

		expect(useStore.getState().apuntado).toBeNull();
		expect(mensajes()[0]).toBe('You aren\'t holding a ranged weapon.');
	});

	test('Enter fuera de alcance | dice el motivo y sigue apuntando; Escape sale sin gastar el turno', () => {
		tile(4, 3).actor = null;
		tile(6, 1).actor = null;
		tile(11, 1).actor = cerca;
		calcularFOV(jugador);
		teclear('f');

		teclear('Enter');

		expect(mensajes()[0]).toBe('It\'s out of range (8 tiles).');
		expect(useStore.getState().apuntado).not.toBeNull();

		teclear('Escape');

		expect(useStore.getState().apuntado).toBeNull();
		expect(flechas.cantidad).toBe(10);
		expect(EventManager.esTurnoDelJugador()).toBe(true);
	});

	test('t, la piedra y Enter | se la arroja al goblin', () => {
		const piedras = darle('piedra', 5);

		teclear('t');
		fireEvent.click(within(screen.getByRole('listbox', { name: 'Items' })).getByRole('option', { name: /stone/ }));

		expect(useStore.getState().ventana).toBeNull();
		expect(useStore.getState().apuntado.tipo).toBe('arrojar');
		expect(useStore.getState().apuntado.titulo).toBe('Throwing: stone');
		expect(cursorEn(tile(4, 3))).toBe(true);

		teclear('Enter');

		expect(piedras.cantidad).toBe(4);
		expect(tile(4, 3).itemDeArriba.idDefinicion).toBe('piedra');
	});

});

describe('el modo apuntar con el mouse (APU-5)', () => {

	beforeEach(() => {
		goblinEn(4, 3);
		goblinEn(6, 1);
		calcularFOV(jugador);
		renderizar();
	});

	test('el cursor sigue al puntero y el clic izquierdo dispara ahí', () => {
		teclear('f');

		PlayerViewController.resolverPunteroSobre(tile(6, 1));
		expect(cursorEn(tile(6, 1))).toBe(true);

		PlayerViewController.resolverClick(tile(6, 1));

		expect(useStore.getState().apuntado).toBeNull();
		expect(flechas.cantidad).toBe(9);
		expect(tile(6, 1).itemDeArriba.idDefinicion).toBe('flecha');
	});

	test('el clic derecho | sale del modo sin abrir el menú', () => {
		teclear('f');

		act(() => PlayerViewController.resolverClickDerecho(tile(6, 1), PUNTO));

		expect(useStore.getState().apuntado).toBeNull();
		expect(useStore.getState().ventana).toBeNull();
	});

	test('un botón de la barra | sale del modo', () => {
		teclear('f');

		PlayerViewController.resolverBoton('disparar');

		expect(useStore.getState().apuntado).toBeNull();
	});

});

describe('arrojar desde el menú contextual (APU-6)', () => {

	test('Throw something at the goblin…, la piedra | se la arroja', () => {
		goblinEn(4, 3);
		const piedras = darle('piedra', 5);
		calcularFOV(jugador);
		renderizar();

		act(() => PlayerViewController.resolverClickDerecho(tile(4, 3), PUNTO));
		fireEvent.click(screen.getByRole('option', { name: /Throw something at the goblin…/ }));

		expect(screen.getByRole('dialog', { name: 'Throw what at the goblin?' })).toBeTruthy();

		fireEvent.click(within(screen.getByRole('listbox', { name: 'Items' })).getByRole('option', { name: /stone/ }));

		expect(piedras.cantidad).toBe(4);
		expect(tile(4, 3).itemDeArriba.idDefinicion).toBe('piedra');
		expect(useStore.getState().ventana).toBeNull();
	});

	test('el menú muestra disparar con su tecla', () => {
		goblinEn(6, 1);
		calcularFOV(jugador);
		renderizar();

		act(() => PlayerViewController.resolverClickDerecho(tile(6, 1), PUNTO));

		expect(screen.getByRole('option', { name: /Shoot the goblin \(\d+%\).*f/ })).toBeTruthy();
	});

});
