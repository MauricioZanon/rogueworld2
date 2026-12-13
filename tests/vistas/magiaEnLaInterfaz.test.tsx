import { act, fireEvent, render, screen, within } from '@testing-library/react';
import React from 'react';
import { MemoryRouter, Route } from 'react-router-dom';
import Actor from '../../src/entidades/Actor';
import { Efectos } from '../../src/entidades/efectos/Efectos';
import EntidadFactory from '../../src/entidades/EntidadFactory';
import { agregarAlInventario } from '../../src/entidades/inventario';
import Item from '../../src/entidades/Item';
import { chanceDeLanzar } from '../../src/entidades/magia/hechizos';
import { Mana } from '../../src/entidades/magia/mana';
import { RegistroDeHechizos } from '../../src/entidades/magia/RegistroDeHechizos';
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
import BarraDeHechizos from '../../src/vistas/gamescreen/components/BarraDeHechizos';
import CapaDeVentanas from '../../src/vistas/gamescreen/components/CapaDeVentanas';
import SideBarVC from '../../src/vistas/gamescreen/components/SideBarVC';
import { olvidarObjetivo } from '../../src/vistas/gamescreen/controllers/apuntar';
import { SIN_HECHIZOS } from '../../src/vistas/gamescreen/controllers/lanzar';
import PlayerViewController from '../../src/vistas/gamescreen/controllers/PlayerViewController';
import { TECLAS_POR_DEFECTO, usarTeclas } from '../../src/vistas/gamescreen/controllers/teclas';
import { describirItem } from '../../src/vistas/gamescreen/utils/describirItem';
import { escucharMagia } from '../../src/vistas/gamescreen/utils/mensajesDeMagia';
import { sincronizarSidebar } from '../../src/vistas/gamescreen/utils/sincronizarSidebar';
import { conTodoIluminado } from '../luzDePrueba';

conTodoIluminado();

/** La interfaz de la magia (spec `specs/archivo/mana-y-hechizos.md`, punto 5). */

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

/** El mapa de abajo (el controlador del jugador, con el teclado), la capa de ventanas, la barra de hechizos y el sidebar. */
function renderizar(): void {
	capturarTeclado((evento) => PlayerViewController.resolverKeyDown(evento, jest.fn()), { alFondo: true });
	render(
		<MemoryRouter initialEntries={ ['/game screen'] }>
			<Route path="/game screen">
				<CapaDeVentanas />
				<BarraDeHechizos />
				<SideBarVC />
			</Route>
		</MemoryRouter>
	);
	sincronizar();
}

/** Como el game loop: copia al store lo que muestran el sidebar y las barras, y deja que React lo dibuje. */
function sincronizar(): void {
	act(() => sincronizarSidebar());
}

function teclear(tecla: string): void {
	act(() => {
		fireEvent.keyDown(window, { key: tecla, code: '', shiftKey: tecla.length === 1 && tecla !== tecla.toLowerCase() });
	});
}

function mensajes(): string[] {
	return useStore.getState().mensajesConsola.map((mensaje) => mensaje.getMensaje().map((parte) => parte.texto).join(''));
}

function botonDelHechizo(nombre: string): HTMLButtonElement {
	return within(screen.getByRole('navigation', { name: 'Spells' })).getByRole('button', { name: new RegExp(nombre) });
}

/** La próxima tirada del `RNG` (la de lanzar): 0 sale bien siempre; 0.99, falla siempre. */
function proximaTirada(valor: number): void {
	jest.spyOn(RNG, 'getRandom').mockReturnValueOnce(valor);
}

let jugador: Actor;
let dejarDeEscuchar: () => void;

beforeEach(() => {
	RNG.setSemilla('magia en la interfaz');
	Mapa.reiniciar();
	for (let x = 0; x <= 14; x++) {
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
	useStore.setState({ mirada: null, apuntado: null, accionPendiente: null, ventana: null, mensajesConsola: [], partidaTerminada: false });
	reiniciarTeclado();
	usarTeclas(TECLAS_POR_DEFECTO);
	olvidarObjetivo();
	dejarDeEscuchar = escucharMagia();
});

afterEach(() => {
	dejarDeEscuchar();
	jest.restoreAllMocks();
});

describe('el maná en el sidebar (HEZI-1)', () => {

	test('muestra el maná con el máximo y cambia al gastarlo', () => {
		renderizar();
		const maximo = Stats.valor(jugador, 'manaMaximo');

		expect(screen.getByText(`Mana ${ maximo } / ${ maximo }`)).toBeInTheDocument();
		expect(screen.getByText(`Mana ${ maximo } / ${ maximo }`).getAttribute('title')).toContain('Max mana');

		Mana.gastar(jugador, 5);
		sincronizar();

		expect(screen.getByText(`Mana ${ maximo - 5 } / ${ maximo }`)).toBeInTheDocument();
	});

});

describe('la barra de hechizos (HEZI-2)', () => {

	test('sin pergaminos | no está', () => {
		renderizar();

		expect(screen.queryByRole('navigation', { name: 'Spells' })).toBeNull();
	});

	test('con dos pergaminos de luz | un botón con la tecla 1, el nombre, cuántos y el costo', () => {
		darle('pergamino_luz', 2);
		renderizar();

		const boton = botonDelHechizo('Light');
		expect(boton).toHaveTextContent('1');
		expect(boton).toHaveTextContent('Light ×2 · 3 mp');
		expect(boton).toBeEnabled();
		expect(boton.getAttribute('title')).toContain(`${ chanceDeLanzar(jugador, RegistroDeHechizos.obtener('luz')) }% to cast`);
	});

	test('apretar 1 | lanza la luz: el jugador ilumina y gasta el pergamino', () => {
		const pergamino = darle('pergamino_luz');
		renderizar();
		proximaTirada(0);

		teclear('1');

		expect(Efectos.tiene(jugador, 'luz_magica')).toBe(true);
		expect(jugador.inventarioComp.items).not.toContain(pergamino);
		expect(mensajes()).toContain('You read the scroll of light. The spell works.');
	});

	test('un clic en el botón | también lo lanza', () => {
		darle('pergamino_luz');
		renderizar();
		proximaTirada(0);

		fireEvent.click(botonDelHechizo('Light'));

		expect(Efectos.tiene(jugador, 'luz_magica')).toBe(true);
	});

	test('sin maná | deshabilitado con Not enough mana', () => {
		darle('pergamino_luz');
		jugador.mana = 1;
		renderizar();

		expect(botonDelHechizo('Light')).toBeDisabled();
		expect(botonDelHechizo('Light').getAttribute('title')).toContain('Not enough mana');
	});

	test('apretar 1 sin maná | la consola lo dice y no pasa nada', () => {
		darle('pergamino_luz');
		jugador.mana = 1;
		renderizar();

		teclear('1');

		expect(mensajes()).toContain('Not enough mana: 1/3.');
		expect(Efectos.tiene(jugador, 'luz_magica')).toBe(false);
	});

});

describe('la ventana de hechizos (HEZI-3)', () => {

	test('sin pergaminos | p lo dice en la consola y no abre nada', () => {
		renderizar();

		teclear('p');

		expect(mensajes()).toContain(SIN_HECHIZOS);
		expect(useStore.getState().ventana).toBeNull();
	});

	test('con pergaminos | p abre Cast a spell con los hechizos y su descripción', () => {
		darle('pergamino_luz');
		darle('pergamino_dardo_de_fuego');
		renderizar();

		teclear('p');

		expect(useStore.getState().ventana).toEqual({ tipo: 'hechizos' });
		const ventana = screen.getByRole('dialog', { name: 'Cast a spell' });
		expect(within(ventana).getByText(/^Light/)).toBeInTheDocument();
		expect(within(ventana).getByText(/^Fire dart/)).toBeInTheDocument();
		expect(within(ventana).getByText(/School: elements/)).toBeInTheDocument();
	});

	test('elegir la luz | cierra la ventana y la lanza', () => {
		darle('pergamino_luz');
		renderizar();
		teclear('p');
		proximaTirada(0);

		teclear('Enter');

		expect(useStore.getState().ventana).toBeNull();
		expect(Efectos.tiene(jugador, 'luz_magica')).toBe(true);
	});

});

describe('apuntar un hechizo (HEZI-4)', () => {

	test('dardo de fuego con un goblin a la vista | 1 apunta al goblin con la chance; Enter lo lanza', () => {
		darle('pergamino_dardo_de_fuego');
		const goblin = goblinEn(5, 1);
		calcularFOV(jugador);
		renderizar();
		const chance = chanceDeLanzar(jugador, RegistroDeHechizos.obtener('dardo_de_fuego'));

		teclear('1');

		const { apuntado } = useStore.getState();
		expect(apuntado.tipo).toBe('hechizo');
		expect(sonIguales(apuntado.posicion, goblin.posicion)).toBe(true);
		expect(apuntado.titulo).toBe('Casting: fire dart (scroll)');
		expect(apuntado.chance).toBe(`${ chance }% to cast`);
		expect(apuntado.alcance).toBe(8);

		const salud = goblin.statsComp.salud.actual;
		proximaTirada(0);
		teclear('Enter');

		expect(useStore.getState().apuntado).toBeNull();
		expect(goblin.statsComp.salud.actual).toBeLessThan(salud);
		expect(mensajes().some((mensaje) => mensaje.startsWith('The fire dart hits the goblin: '))).toBe(true);
	});

	test('un objetivo fuera de alcance | dice el motivo y sigue apuntando', () => {
		darle('pergamino_dardo_de_fuego');
		goblinEn(12, 1);
		calcularFOV(jugador);
		renderizar();

		teclear('1');
		expect(useStore.getState().apuntado.motivo).toBe('It\'s out of range (8 tiles).');
		teclear('Enter');

		expect(mensajes()).toContain('It\'s out of range (8 tiles).');
		expect(useStore.getState().apuntado).not.toBeNull();
	});

	test('temblor | el modo muestra los tiles del área', () => {
		darle('pergamino_temblor');
		goblinEn(5, 3);
		calcularFOV(jugador);
		renderizar();

		teclear('1');

		const { apuntado } = useStore.getState();
		expect(apuntado.area).toHaveLength(9);
		expect(apuntado.area.some((posicion) => sonIguales(posicion, tile(4, 2).posicion))).toBe(true);
		expect(apuntado.area.some((posicion) => sonIguales(posicion, tile(6, 4).posicion))).toBe(true);
	});

	test('escape | sale sin lanzar', () => {
		darle('pergamino_dardo_de_fuego');
		goblinEn(5, 1);
		calcularFOV(jugador);
		renderizar();

		teclear('1');
		teclear('Escape');

		expect(useStore.getState().apuntado).toBeNull();
		expect(jugador.inventarioComp.items.some((item) => item.id === 'pergamino_dardo_de_fuego')).toBe(true);
	});

	test('dañino contra un aldeano | pide confirmación con el aviso', () => {
		darle('pergamino_dardo_de_fuego');
		const aldeano = EntidadFactory.crearEntidad('aldeano');
		tile(4, 1).actor = aldeano;
		calcularFOV(jugador);
		renderizar();

		teclear('1');
		act(() => {
			PlayerViewController.resolverClick(tile(4, 1));
		});

		const { ventana } = useStore.getState();
		expect(ventana?.tipo).toBe('atacarNeutral');
		expect(screen.getByText('Cast fire dart at the villager? The villagers will turn hostile.')).toBeInTheDocument();

		proximaTirada(0);
		teclear('Enter');

		expect(aldeano.statsComp.salud.actual).toBeLessThan(Stats.valor(aldeano, 'saludMaxima'));
	});

});

describe('los pergaminos en el inventario (HEZI-5)', () => {

	test('describirItem dice el hechizo, la escuela y la chance', () => {
		const pergamino = darle('pergamino_dardo_de_fuego');
		const chance = chanceDeLanzar(jugador, RegistroDeHechizos.obtener('dardo_de_fuego'));

		const lineas = describirItem(pergamino, jugador);

		expect(lineas).toContain('Spell scroll: fire dart (elements).');
		expect(lineas).toContain(`Chance to cast: ${ chance }%.`);
		expect(lineas).toContain('Cost: 5 mana.');
		expect(lineas).toContain('The scroll crumbles when the spell works.');
	});

	test('el inventario ofrece Cast en un pergamino', () => {
		// Así el pergamino es el primer item.
		jugador.inventarioComp.items = [];
		darle('pergamino_luz');
		renderizar();

		teclear('i');
		teclear('Enter');

		expect(within(screen.getByRole('listbox', { name: 'Actions' })).getByRole('option', { name: /Cast/ })).toBeInTheDocument();
	});

	test('Cast lanza el hechizo y cierra el inventario', () => {
		// Así el pergamino es el primer item.
		jugador.inventarioComp.items = [];
		darle('pergamino_luz');
		renderizar();
		teclear('i');
		teclear('Enter');
		proximaTirada(0);

		fireEvent.click(within(screen.getByRole('listbox', { name: 'Actions' })).getByRole('option', { name: /Cast/ }));

		expect(Efectos.tiene(jugador, 'luz_magica')).toBe(true);
		expect(useStore.getState().ventana).toBeNull();
	});

});

describe('los mensajes de la magia (HEZI-6)', () => {

	test('un hechizo que falla | The spell fails.', () => {
		darle('pergamino_ojos_de_gato');
		renderizar();
		// Falla y no hay contragolpe.
		jest.spyOn(RNG, 'getRandom').mockReturnValueOnce(0.99).mockReturnValueOnce(0.99);

		teclear('1');

		expect(mensajes()).toContain('The spell fails.');
	});

	test('un contragolpe | The spell backfires: N damage.', () => {
		darle('pergamino_luz');
		renderizar();
		// Falla y hay contragolpe.
		jest.spyOn(RNG, 'getRandom').mockReturnValueOnce(0.99).mockReturnValueOnce(0);

		teclear('1');

		expect(mensajes().some((mensaje) => /^The spell backfires: \d+ damage\.$/.test(mensaje))).toBe(true);
	});

	test('curar heridas | You heal N health.', () => {
		darle('pergamino_curar_heridas');
		jugador.statsComp.salud.actual = 5;
		renderizar();
		proximaTirada(0);

		teclear('1');

		expect(mensajes()).toContain('You heal 8 health.');
	});

});

describe('los comandos (HEZI-3, HEZI-6)', () => {

	test('p es Cast y del 1 al 9 son los hechizos de la barra', () => {
		expect(TECLAS_POR_DEFECTO.lanzar).toEqual(['p']);
		expect(TECLAS_POR_DEFECTO.hechizo_1).toEqual(['1']);
		expect(TECLAS_POR_DEFECTO.hechizo_9).toEqual(['9']);
	});

});
