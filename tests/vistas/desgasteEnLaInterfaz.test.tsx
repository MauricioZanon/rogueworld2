import { fireEvent, render, screen } from '@testing-library/react';
import React from 'react';
import { MemoryRouter, Route } from 'react-router-dom';
import Acciones from '../../src/entidades/acciones/Acciones';
import { Actividades } from '../../src/entidades/actividades/Actividades';
import Actor from '../../src/entidades/Actor';
import EntidadFactory from '../../src/entidades/EntidadFactory';
import { agregarAlInventario } from '../../src/entidades/inventario';
import Item from '../../src/entidades/Item';
import { experienciaParaNivel } from '../../src/entidades/skills/niveles';
import { gastar } from '../../src/entidades/desgaste';
import Mapa from '../../src/mapa/Mapa';
import { obtenerLocal } from '../../src/mapa/Posicion';
import Tile from '../../src/mapa/Tile';
import { useStore } from '../../src/store/store';
import { IdEntidad } from '../../src/types/types';
import { EventManager } from '../../src/utils/event-manager/eventManager';
import { Eventos } from '../../src/utils/eventos/Eventos';
import { calcularFOV } from '../../src/utils/FOV/FOV';
import RNG from '../../src/utils/RNG/RNG';
import { Tiempo } from '../../src/utils/tiempo/Tiempo';
import { capturarTeclado, reiniciarTeclado } from '../../src/vistas/componentes/teclado';
import CapaDeVentanas from '../../src/vistas/gamescreen/components/CapaDeVentanas';
import { vistaDelEquipo } from '../../src/vistas/gamescreen/controllers/controlEquipo';
import PlayerViewController from '../../src/vistas/gamescreen/controllers/PlayerViewController';
import { CONSEJOS } from '../../src/vistas/gamescreen/utils/consejos';
import { describirItem } from '../../src/vistas/gamescreen/utils/describirItem';
import { escucharItems } from '../../src/vistas/gamescreen/utils/mensajesDeItems';
import { dadosFijos as dados } from '../dadosFijos';
import { conTodoIluminado } from '../luzDePrueba';
import { yaLoDescubrio } from '../sigiloDePrueba';

conTodoIluminado();

/** El desgaste en la interfaz (spec `specs/archivo/54-desgaste-y-reparacion.md`, punto 5). En `z = 1`, todo pared salvo lo excavado. */

function tile(x: number, y: number): Tile {
	return Mapa.obtenerTile(obtenerLocal({ x, y, z: 1 }));
}

function poner(x: number, y: number, terreno: IdEntidad, feature: IdEntidad | null = null): Tile {
	const elTile = tile(x, y);
	elTile.terreno = EntidadFactory.obtenerDefinicion(terreno);
	elTile.feature = feature ? EntidadFactory.obtenerDefinicion(feature) : null;
	return elTile;
}

/** Un item en el inventario, con esa fracción de su durabilidad. */
function darle(id: string, { cantidad = 1, fraccion }: { cantidad?: number, fraccion?: number } = {}): Item {
	const item = agregarAlInventario(jugador, EntidadFactory.crearItem(id as IdEntidad, cantidad));
	if (fraccion !== undefined) item.durabilidad = Math.round(item.durabilidadMaxima * fraccion);
	return item;
}

/** Lo mismo, y se lo pone. */
function puesto(id: string, fraccion?: number): Item {
	const item = darle(id);
	Acciones.equipar(jugador, item);
	if (fraccion !== undefined) item.durabilidad = Math.round(item.durabilidadMaxima * fraccion);
	return item;
}

/** Como el game loop: avanza mientras el jugador tiene una actividad en curso (con un tope). */
function avanzarMientrasHaga(): void {
	for (let i = 0; i < 20000 && Actividades.enCurso(jugador); i++) {
		EventManager.avanzar({ pasosDeActividad: 20 });
	}
}

/** Herrería a ese nivel, el martillo, el yunque al lado y con qué reparar la espada. */
function enLaHerreria({ nivel = 3, lingotes = 2 } = {}): void {
	jugador.skills = { smithing: experienciaParaNivel(nivel) };
	poner(5, 4, 'dirt_floor', 'anvil' as IdEntidad);
	darle('hammer');
	darle('plant_fiber', { cantidad: 4 });
	if (lingotes) darle('iron_ingot', { cantidad: lingotes });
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

function pestañas(): string[] {
	return screen.queryAllByRole('tab').map((pestaña) => pestaña.textContent);
}

let jugador: Actor;
let dejarDeEscuchar: () => void;

beforeEach(() => {
	RNG.setSemilla('desgaste');
	Mapa.reiniciar();
	Tiempo.reiniciar();
	Eventos.reiniciar();
	EventManager.reiniciar();
	EventManager.usarPasosGrandes(false);
	for (let x = 0; x <= 8; x++) {
		for (let y = 0; y <= 8; y++) {
			poner(x, y, 'dirt_floor');
			tile(x, y).actor = null;
		}
	}
	jugador = EntidadFactory.crearEntidad('player');
	jugador.inventarioComp.items.length = 0;
	jugador.inventarioComp.equipo = {};
	tile(4, 4).actor = jugador;
	calcularFOV(jugador);
	useStore.getState().usarComoPlayer(jugador);
	useStore.setState({ mirada: null, accionPendiente: null, construccion: null, ventana: null, mensajesConsola: [] });
	reiniciarTeclado();
	dejarDeEscuchar = escucharItems();
	EventManager.avanzar();
});

afterEach(() => {
	dejarDeEscuchar();
	reiniciarTeclado();
});

describe('el nombre y la descripción (DUI-1)', () => {

	test.each([
		['short_sword', 1, 'short sword', 'Durability 300/300.'],
		['short_sword', 0.4, 'short sword (worn)', 'Durability 120/300: worn, -20% damage, 25% slower as a tool.'],
		['short_sword', 0.2, 'short sword (badly worn)', 'Durability 60/300: badly worn, -40% damage, 50% slower as a tool.'],
		['short_sword', 0, 'short sword (broken)', 'Durability 0/300: broken, useless until repaired.'],
		['leather_armor', 0.4, 'leather armor (worn)', 'Durability 60/150: worn, armor 0 instead of 1.'],
		['axe', 0.4, 'axe (worn)', 'Durability 120/300: worn, -20% damage, 25% slower as a tool.'],
	])('%s al %d | %s', (id, fraccion, nombre, linea) => {
		const item = darle(id, { fraccion });

		expect(item.nombreConCantidad()).toBe(nombre);
		expect(describirItem(item)).toContain(linea);
	});

});

describe('la consola (DUI-4)', () => {

	test('se gasta, se rompe y ataca con ella rota | lo dice cada vez que pasa', () => {
		const espada = puesto('short_sword', 0.5);
		espada.durabilidad = 151;
		useStore.setState({ mensajesConsola: [] });

		gastar(espada, jugador);
		gastar(espada, jugador);
		gastar(espada, jugador, 200);
		const goblin = yaLoDescubrio(EntidadFactory.crearEntidad('goblin'));
		tile(3, 4).actor = goblin;
		Acciones.atacar(jugador, tile(3, 4), dados({ tirada: 1 }));

		expect(mensajes().reverse()).toEqual(['Your short sword is wearing out.', 'Your short sword breaks!', 'Your short sword is broken.']);
	});

	test('lo de otro | no', () => {
		const goblin = EntidadFactory.crearEntidad('goblin');

		gastar(goblin.inventarioComp.equipo.manoPrincipal, goblin, 80);

		expect(mensajes()).toEqual([]);
	});

});

describe('la ventana de equipo (DUI-3)', () => {

	test('la espada rota | lo dice', () => {
		puesto('short_sword', 0);

		expect(JSON.stringify(vistaDelEquipo(jugador))).toContain('short sword (broken)');
	});

});

describe('reparar desde el inventario (DUI-2)', () => {

	function abrirCon(item: Item): HTMLElement {
		renderizar();
		teclear('i');
		fireEvent.click(screen.getByRole('option', { name: new RegExp(item.nombreComp.nombre) }));
		return screen.queryByRole('option', { name: /Repair/ });
	}

	test('sin la skill | deshabilitada, con el motivo', () => {
		const opcion = abrirCon(darle('short_sword', { fraccion: 0.4 }));

		expect(opcion.getAttribute('aria-disabled')).toBe('true');
		expect(document.body.textContent).toContain('You need smithing 3 to repair the short sword.');
	});

	test('con todo | la repara y lo dice', () => {
		const espada = darle('short_sword', { fraccion: 0.4 });
		enLaHerreria();

		fireEvent.click(abrirCon(espada));
		expect(useStore.getState().ventana).toBeNull();
		expect(jugador.actividad?.id).toBe('reparar');
		avanzarMientrasHaga();

		expect(espada.durabilidad).toBeUndefined();
		expect(mensajes()).toContain('You repair the short sword.');
	});

	test('el pan | no tiene la acción', () => {
		expect(abrirCon(darle('bread'))).toBeNull();
	});

});

describe('la pestaña Repair (DUI-2)', () => {

	test('sin nada gastado | no está', () => {
		darle('short_sword');
		renderizar();
		teclear('m');

		expect(pestañas()).toContain('All');
		expect(pestañas()).not.toContain('Repair');
	});

	test('con la espada gastada | la muestra, con lo que falta; elegirla sin poder dice por qué', () => {
		puesto('short_sword', 0.4);
		renderizar();
		teclear('m');
		fireEvent.click(screen.getByRole('tab', { name: 'Repair' }));

		const opciones = screen.getAllByRole('option');
		expect(opciones).toHaveLength(1);
		expect(opciones[0].textContent).toContain('Short sword (worn), equipped');
		expect(document.body.textContent).toContain('Durability 120/300: worn, -20% damage, 25% slower as a tool.');
		expect(document.body.textContent).toMatch(/✗.*iron ingot/);
	});

	test('con todo | elegirla empieza a repararla', () => {
		puesto('short_sword', 0.4);
		enLaHerreria();
		renderizar();
		teclear('m');
		fireEvent.click(screen.getByRole('tab', { name: 'Repair' }));
		fireEvent.click(screen.getAllByRole('option')[0]);

		expect(jugador.actividad?.id).toBe('reparar');
		expect(Actividades.enCurso(jugador)).toBe(true);
		expect(useStore.getState().ventana).toBeNull();
	});

});

test('el consejo (DUI-5) | cuando lleva algo gastado', () => {
	const consejo = CONSEJOS.find(({ id }) => id === 'desgaste');
	const condicion = (consejo.disparador as { condicion: (jugador: Actor) => boolean }).condicion;
	const espada = darle('short_sword');

	expect(consejo.texto).toBe('Tip: Gear wears out with use. Repair it with the same skill used to make it.');
	expect(condicion(jugador)).toBe(false);
	espada.durabilidad = 100;
	expect(condicion(jugador)).toBe(true);
});
