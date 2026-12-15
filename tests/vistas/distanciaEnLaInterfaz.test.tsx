import { act, fireEvent, render, screen, within } from '@testing-library/react';
import React from 'react';
import { MemoryRouter, Route } from 'react-router-dom';
import Acciones from '../../src/entidades/acciones/Acciones';
import Actor from '../../src/entidades/Actor';
import EntidadFactory from '../../src/entidades/EntidadFactory';
import { ponerEquipo } from '../../src/entidades/equipo';
import { agregarAlInventario } from '../../src/entidades/inventario';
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
import SideBarVC from '../../src/vistas/gamescreen/components/SideBarVC';
import { motivosDelMenuDeAcciones } from '../../src/vistas/gamescreen/controllers/menuDeAcciones';
import PlayerViewController from '../../src/vistas/gamescreen/controllers/PlayerViewController';
import { TECLAS_POR_DEFECTO, usarTeclas } from '../../src/vistas/gamescreen/controllers/teclas';
import { describirItem } from '../../src/vistas/gamescreen/utils/describirItem';
import { resumenDeCombate } from '../../src/vistas/gamescreen/utils/describirEquipo';
import { textoDeAtaque } from '../../src/vistas/gamescreen/utils/mensajesDeCombate';
import { escucharItems } from '../../src/vistas/gamescreen/utils/mensajesDeItems';
import { registrarMovimientoDelPuntero, sincronizarTooltip } from '../../src/vistas/gamescreen/utils/tooltip';
import { conTodoIluminado } from '../luzDePrueba';

conTodoIluminado();

/** Los ataques a distancia en la interfaz (spec `specs/archivo/ataques-a-distancia.md`, punto 4). */

function tile(x: number, y: number): Tile {
	return Mapa.obtenerTile(obtenerLocal({ x, y, z: 1 }));
}

function darle(id: string, cantidad = 1): Item {
	return agregarAlInventario(jugador, EntidadFactory.crearItem(id as IdEntidad, cantidad));
}

function mensajes(): string[] {
	return useStore.getState().mensajesConsola.map((mensaje) => mensaje.getMensaje().map((parte) => parte.texto).join(''));
}

const PUNTO = { x: 10, y: 10, ancho: 800, alto: 600 };

let jugador: Actor;
let goblin: Actor;

beforeEach(() => {
	RNG.setSemilla('distancia en la interfaz');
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
	goblin = EntidadFactory.crearEntidad('goblin');
	tile(5, 1).actor = goblin;
	useStore.getState().usarComoPlayer(jugador);
	useStore.setState({
		mirada: null, apuntado: null, accionPendiente: null, ventana: null, mensajesConsola: [], partidaTerminada: false, tooltip: null,
	});
	calcularFOV(jugador);
	reiniciarTeclado();
	usarTeclas(TECLAS_POR_DEFECTO);
});

describe('el tooltip con un arma a distancia (DII-1)', () => {

	beforeEach(() => registrarMovimientoDelPuntero());

	test('con el arco, sobre un goblin lejano | anticipa el disparo y tiene la trayectoria', () => {
		ponerEquipo(jugador, EntidadFactory.crearItem('arco_corto'));
		darle('flecha', 10);

		sincronizarTooltip({ tile: tile(5, 1), punto: PUNTO });

		const { tooltip } = useStore.getState();
		expect(tooltip.descripcion[tooltip.descripcion.length - 1]).toMatch(/^Left click: shoot \(\d+% to hit\)\.$/);
		expect(tooltip.trayectoria).toHaveLength(4);
	});

	test('sin el arco | ni la línea ni la trayectoria', () => {
		sincronizarTooltip({ tile: tile(5, 1), punto: PUNTO });

		const { tooltip } = useStore.getState();
		expect(tooltip.descripcion.join('\n')).not.toMatch(/shoot/);
		expect(tooltip.trayectoria).toBeUndefined();
	});

});

describe('el sidebar (DII-2, DII-6)', () => {

	function renderizarSidebar(): void {
		render(
			<MemoryRouter initialEntries={ ['/game screen'] }>
				<Route path="/game screen" component={ SideBarVC } />
			</MemoryRouter>
		);
	}

	test('apuntando | el título, el objetivo, la chance, el alcance y las teclas del modo', () => {
		renderizarSidebar();

		act(() => useStore.getState().setApuntado({
			tipo: 'disparar', posicion: tile(5, 1).posicion, trayectoria: [], titulo: 'Shooting: short bow (10 arrows)',
			descripcion: ['Goblin'], chance: '70% to hit', alcance: 8,
		}));

		expect(screen.getByText('Shooting: short bow (10 arrows)')).toBeInTheDocument();
		expect(screen.getByText('Goblin')).toBeInTheDocument();
		expect(screen.getByText(/70% to hit/)).toBeInTheDocument();
		expect(screen.getByText(/Range 8/)).toBeInTheDocument();
		expect(screen.getByText(/Tab: next target · Enter \/ f: shoot · Esc: cancel/)).toBeInTheDocument();
	});

	test('apuntando a algo que no se puede | el motivo', () => {
		renderizarSidebar();

		act(() => useStore.getState().setApuntado({
			tipo: 'arrojar', indiceItem: 0, posicion: tile(9, 1).posicion, trayectoria: [], titulo: 'Throwing: stone',
			descripcion: [], motivo: 'It\'s out of range (5 tiles).', alcance: 5,
		}));

		expect(screen.getByText('It\'s out of range (5 tiles).')).toBeInTheDocument();
		expect(screen.getByText(/Enter \/ t: throw/)).toBeInTheDocument();
	});

	test('el disparo del arma | Ranged 3–7 (10 arrows), sin flechas (no arrows) y sin arco, nada', () => {
		expect(resumenDeCombate(jugador).distancia).toBeUndefined();

		ponerEquipo(jugador, EntidadFactory.crearItem('arco_corto'));

		expect(resumenDeCombate(jugador).distancia).toBe('Ranged 3–7 (no arrows)');

		darle('flecha', 10);

		expect(resumenDeCombate(jugador).distancia).toBe('Ranged 3–7 (10 arrows)');
	});

	test('la ventana de equipo muestra el disparo', () => {
		ponerEquipo(jugador, EntidadFactory.crearItem('arco_corto'));
		darle('flecha', 10);
		render(<MemoryRouter><CapaDeVentanas /></MemoryRouter>);

		act(() => useStore.getState().setVentana({ tipo: 'equipo' }));

		expect(within(screen.getByRole('dialog', { name: 'Equipment' })).getByText('Ranged 3–7 (10 arrows)')).toBeInTheDocument();
	});

});

describe('la consola (DII-3)', () => {

	let esqueleto: Actor;
	let piedra: Item;

	beforeEach(() => {
		esqueleto = EntidadFactory.crearEntidad('esqueleto');
		piedra = EntidadFactory.crearItem('piedra');
	});

	test.each([
		['el jugador dispara y acierta', () => ({ atacante: jugador, objetivo: goblin, tipo: 'disparo' as const, acerto: true, daño: 4 }), 'You shoot the goblin: 4 damage.'],
		['el jugador dispara y falla', () => ({ atacante: jugador, objetivo: goblin, tipo: 'disparo' as const, acerto: false, daño: 0 }), 'You shoot at the goblin and miss.'],
		['el jugador dispara sin hacer daño', () => ({ atacante: jugador, objetivo: goblin, tipo: 'disparo' as const, acerto: true, daño: 0 }), 'You shoot the goblin, but you do no damage.'],
		['el jugador arroja y acierta', () => ({ atacante: jugador, objetivo: goblin, tipo: 'arrojar' as const, acerto: true, daño: 2 }), 'You throw a stone at the goblin: 2 damage.'],
		['el jugador arroja y falla', () => ({ atacante: jugador, objetivo: goblin, tipo: 'arrojar' as const, acerto: false, daño: 0 }), 'You throw a stone at the goblin and miss.'],
		['un goblin le dispara al jugador', () => ({ atacante: goblin, objetivo: jugador, tipo: 'disparo' as const, acerto: true, daño: 3 }), 'The goblin shoots you: 3 damage.'],
		['un goblin le falla al jugador', () => ({ atacante: goblin, objetivo: jugador, tipo: 'disparo' as const, acerto: false, daño: 0 }), 'The goblin shoots at you and misses.'],
		['un goblin le arroja algo al jugador', () => ({ atacante: goblin, objetivo: jugador, tipo: 'arrojar' as const, acerto: true, daño: 2 }), 'The goblin throws a stone at you: 2 damage.'],
		['un goblin le arroja algo al jugador y falla', () => ({ atacante: goblin, objetivo: jugador, tipo: 'arrojar' as const, acerto: false, daño: 0 }), 'The goblin throws a stone at you and misses.'],
		['entre otros, un disparo', () => ({ atacante: goblin, objetivo: esqueleto, tipo: 'disparo' as const, acerto: true, daño: 3 }), 'The goblin shoots the skeleton: 3 damage.'],
		['entre otros, un disparo fallado', () => ({ atacante: goblin, objetivo: esqueleto, tipo: 'disparo' as const, acerto: false, daño: 0 }), 'The goblin shoots at the skeleton and misses.'],
		['entre otros, algo arrojado', () => ({ atacante: goblin, objetivo: esqueleto, tipo: 'arrojar' as const, acerto: true, daño: 1 }), 'The goblin throws a stone at the skeleton: 1 damage.'],
	] as const)('%s', (_caso, datos, texto) => {
		expect(textoDeAtaque({ critico: false, proyectil: piedra, ...datos() }, jugador)).toBe(texto);
	});

	test('un crítico | con Critical! delante', () => {
		expect(textoDeAtaque({ atacante: jugador, objetivo: goblin, tipo: 'disparo', acerto: true, critico: true, daño: 8 }, jugador))
			.toBe('Critical! You shoot the goblin: 8 damage.');
	});

	test('arrojar a un tile vacío | You throw the bread.', () => {
		const dejarDeEscuchar = escucharItems();
		const pan = jugador.inventarioComp.items[0];

		Acciones.arrojar(jugador, pan, tile(2, 2));

		expect(mensajes()[0]).toBe('You throw the bread.');
		dejarDeEscuchar();
	});

});

describe('el inventario (DII-4)', () => {

	function renderizar(): void {
		capturarTeclado((evento) => PlayerViewController.resolverKeyDown(evento, jest.fn()), { alFondo: true });
		render(
			<MemoryRouter initialEntries={ ['/game screen'] }>
				<Route path="/game screen" component={ CapaDeVentanas } />
			</MemoryRouter>
		);
	}

	function opcionDelItem(nombre: RegExp): HTMLElement {
		return within(screen.getByRole('listbox', { name: 'Items' })).getByRole('option', { name: nombre });
	}

	test('t | la cota de malla, deshabilitada con el motivo', () => {
		darle('cota_malla');
		renderizar();

		fireEvent.keyDown(window, { key: 't', code: '' });

		expect(screen.getByRole('dialog', { name: 'Throw what?' })).toBeInTheDocument();
		expect(opcionDelItem(/chain mail/)).toHaveAttribute('aria-disabled', 'true');
		expect(opcionDelItem(/chain mail/)).toHaveTextContent('It\'s too heavy to throw.');
		expect(opcionDelItem(/bread/)).not.toHaveAttribute('aria-disabled', 'true');
	});

	test('Throw en el modo ver | entra en el modo apuntar con ese item', () => {
		darle('piedra', 3);
		renderizar();

		fireEvent.keyDown(window, { key: 'i', code: '' });
		fireEvent.click(opcionDelItem(/stones/));
		fireEvent.click(within(screen.getByRole('listbox', { name: 'Actions' })).getByRole('option', { name: /Throw/ }));

		expect(useStore.getState().ventana).toBeNull();
		expect(useStore.getState().apuntado).toMatchObject({ tipo: 'arrojar', titulo: 'Throwing: stone' });
	});

});

describe('la descripción de los items (DII-5)', () => {

	test('el arco y la piedra', () => {
		expect(describirItem(EntidadFactory.crearItem('arco_corto'))).toContain('Ranged: damage 3–7, range 8, shoots arrows.');
		expect(describirItem(EntidadFactory.crearItem('piedra'))).toContain('Thrown: damage 1–3.');
		expect(describirItem(EntidadFactory.crearItem('arco_corto'))).toContain('Skill: bows.');
	});

});

describe('la barra (DII-7)', () => {

	test('sin arco | Fire deshabilitado con el motivo; sin nada para arrojar, Throw también', () => {
		expect(motivosDelMenuDeAcciones().disparar).toBe('You aren\'t holding a ranged weapon.');
		expect(motivosDelMenuDeAcciones().arrojar).toBeUndefined();

		jugador.inventarioComp.items.splice(0);

		expect(motivosDelMenuDeAcciones().arrojar).toBe('You have nothing to throw.');
	});

	test('con el arco y flechas | Fire habilitado', () => {
		ponerEquipo(jugador, EntidadFactory.crearItem('arco_corto'));
		darle('flecha', 2);

		expect(motivosDelMenuDeAcciones().disparar).toBeUndefined();
	});

});
