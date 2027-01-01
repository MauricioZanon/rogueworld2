import { act, fireEvent, render, screen, within } from '@testing-library/react';
import React from 'react';
import { MemoryRouter, Route } from 'react-router-dom';
import Actor from '../../src/entidades/Actor';
import Definiciones from '../../src/entidades/Definiciones';
import { Efectos } from '../../src/entidades/efectos/Efectos';
import { anotar, conoce } from '../../src/entidades/enciclopedia/conocimiento';
import EntidadFactory from '../../src/entidades/EntidadFactory';
import { agregarAlInventario } from '../../src/entidades/inventario';
import { usarVariantes } from '../../src/mapa/locaciones/locaciones';
import { LOCACIONES_DEL_INICIO } from '../../src/mapa/locaciones/locacionesDelInicio';
import { RegistroDeLocaciones } from '../../src/mapa/locaciones/RegistroDeLocaciones';
import { regionDe } from '../../src/mapa/locaciones/regiones';
import Mapa from '../../src/mapa/Mapa';
import { obtenerLocal } from '../../src/mapa/Posicion';
import Tile from '../../src/mapa/Tile';
import { PuntoEnElMapa, useStore } from '../../src/store/store';
import { IdEntidad } from '../../src/types/types';
import { EventManager } from '../../src/utils/event-manager/eventManager';
import { calcularFOV } from '../../src/utils/FOV/FOV';
import RNG from '../../src/utils/RNG/RNG';
import { Tiempo } from '../../src/utils/tiempo/Tiempo';
import { capturarTeclado, reiniciarTeclado } from '../../src/vistas/componentes/teclado';
import CapaDeVentanas from '../../src/vistas/gamescreen/components/CapaDeVentanas';
import SideBarVC from '../../src/vistas/gamescreen/components/SideBarVC';
import { mirar } from '../../src/vistas/gamescreen/controllers/accionesDelJugador';
import { abrirComercio } from '../../src/vistas/gamescreen/controllers/controlComercio';
import { abrirContenedores } from '../../src/vistas/gamescreen/controllers/controlContenedores';
import { abrirEnciclopedia } from '../../src/vistas/gamescreen/controllers/controlEnciclopedia';
import PlayerViewController from '../../src/vistas/gamescreen/controllers/PlayerViewController';
import { TECLAS_POR_DEFECTO, usarTeclas } from '../../src/vistas/gamescreen/controllers/teclas';
import { seccionesDeLaAyuda } from '../../src/vistas/gamescreen/controllers/ayuda';
import { entradaDeLaEnciclopedia } from '../../src/vistas/gamescreen/utils/entradaDeLaEnciclopedia';
import { describirItem } from '../../src/vistas/gamescreen/utils/describirItem';
import { conTodoIluminado } from '../luzDePrueba';
import { MemoriaDeTiles } from '../../src/entidades/vision/memoria';

/** La enciclopedia y examinar (spec `specs/archivo/25-ayuda-en-el-juego.md`, sección 3). */

conTodoIluminado();

const PUNTO: PuntoEnElMapa = { x: 100, y: 80, ancho: 800, alto: 600 };

/** En `z = 1` todo es pared salvo lo que se excava. */
function tile(x: number, y: number): Tile {
	return Mapa.obtenerTile(obtenerLocal({ x, y, z: 1 }));
}

let jugador: Actor;

function actorEn(id: string, x: number, y: number): Actor {
	const actor = EntidadFactory.crearEntidad(id as IdEntidad);
	tile(x, y).actor = actor;
	return actor;
}

/** Como `GameScreenVC`: el controlador del jugador abajo, el sidebar y las ventanas encima del mapa. */
function renderizar(): void {
	capturarTeclado((evento) => PlayerViewController.resolverKeyDown(evento), { alFondo: true });
	render(
		<MemoryRouter initialEntries={ ['/game screen'] }>
			<Route path="/game screen">
				<SideBarVC />
				<CapaDeVentanas />
			</Route>
		</MemoryRouter>
	);
}

/** Un `keydown` como lo da el navegador: una mayúscula, con shift. */
function teclear(tecla: string): void {
	act(() => {
		fireEvent.keyDown(window, { key: tecla, code: '', shiftKey: /^[A-Z]$/.test(tecla) });
	});
}

function ventana(): HTMLElement {
	return screen.getByRole('dialog', { name: 'Encyclopedia' });
}

function pestaña(nombre: RegExp): HTMLElement {
	return within(ventana()).getByRole('tab', { name: nombre });
}

function opciones(): string[] {
	return within(ventana()).queryAllByRole('option').map((opcion) => opcion.textContent.trim());
}

function resaltada(): string {
	return within(ventana()).getByRole('option', { selected: true }).textContent.trim();
}

beforeEach(() => {
	RNG.setSemilla('enciclopedia en la interfaz');
	Mapa.reiniciar();
	for (let x = 0; x <= 8; x++) {
		for (let y = 0; y <= 6; y++) {
			tile(x, y).terreno = EntidadFactory.obtenerDefinicion('dirt_floor');
			tile(x, y).actor = null;
		}
	}
	EventManager.reiniciar();
	jugador = actorEn('player', 1, 1);
	useStore.getState().usarComoPlayer(jugador);
	useStore.setState({ mirada: null, accionPendiente: null, ventana: null, mensajesConsola: [], partidaTerminada: false, efectosJugador: [] });
	reiniciarTeclado();
	usarTeclas(TECLAS_POR_DEFECTO);
});

afterAll(() => {
	usarTeclas(TECLAS_POR_DEFECTO);
});

describe('las entradas (ENCV-1)', () => {

	test('la del goblin | empieza con su descripción y dice Hostile; la de un aldeano, Not hostile', () => {
		const goblin = entradaDeLaEnciclopedia('criaturas', 'goblin', jugador);
		const aldeano = entradaDeLaEnciclopedia('criaturas', 'villager', jugador);

		expect(goblin.nombre).toBe('goblin');
		expect(goblin.simbolo).toBe(Definiciones.obtener('goblin').renderComp.simbolo);
		expect(goblin.lineas[0]).toBe(Definiciones.obtener('goblin').descripcion);
		expect(goblin.lineas).toContain('Hostile.');
		expect(aldeano.lineas).toContain('Not hostile.');
	});

	test('un animal que huye | lo dice', () => {
		expect(entradaDeLaEnciclopedia('criaturas', 'deer', jugador).lineas).toContain('Shy: runs away when you get close.');
	});

	test('la de una espada corta | dice su daño y su peso, y no la cantidad', () => {
		const { lineas } = entradaDeLaEnciclopedia('items', 'short_sword', jugador);

		expect(lineas.join(' ')).toMatch(/weapon: damage \d+–\d+/);
		expect(lineas.join(' ')).toMatch(/Weighs [\d.]+ kg\./);
		expect(lineas.join(' ')).not.toMatch(/each|in total/);
	});

	test('la de una antorcha | no dice cuánta carga le queda, aunque la del inventario sí', () => {
		const antorcha = EntidadFactory.crearItem('torch' as IdEntidad);
		antorcha.restante = antorcha.combustibleMaximo / 2;

		expect(describirItem(antorcha, jugador).join(' ')).toMatch(/Fuel left/);
		expect(entradaDeLaEnciclopedia('items', 'torch', jugador).lineas.join(' ')).not.toMatch(/Fuel left|no fuel/);
	});

	test('la de un efecto | su descripción, sus modificadores y si es perjudicial', () => {
		const { lineas } = entradaDeLaEnciclopedia('efectos', 'bleeding', jugador);

		expect(lineas[0]).toBe(Efectos.obtener('bleeding').descripcion);
		expect(lineas).toContain('Harmful.');
	});

	test('la del agua profunda | dice You can\'t swim. a quien no nada', () => {
		expect(entradaDeLaEnciclopedia('terrenos', 'deep_water', jugador).lineas.join(' ')).toContain('You can\'t swim');
	});

	test('una pared | no se pisa', () => {
		expect(entradaDeLaEnciclopedia('terrenos', 'stone_wall', jugador).lineas).toContain('You can\'t walk through it.');
	});

	test('el barro | se cruza despacio', () => {
		expect(entradaDeLaEnciclopedia('terrenos', 'mud', jugador).lineas).toContain('Slow to cross.');
	});

	test('la de un arbusto de bayas | qué se recolecta', () => {
		expect(entradaDeLaEnciclopedia('terrenos', 'berry_bush', jugador).lineas.join(' ')).toMatch(/Gather .*: berr/);
	});

	test('la de un árbol | con qué herramienta', () => {
		expect(entradaDeLaEnciclopedia('terrenos', 'tree', jugador).lineas.join(' ')).toMatch(/Gather with a chopping tool: logs/);
	});

	test('la de un santuario | qué enseña', () => {
		expect(entradaDeLaEnciclopedia('terrenos', 'shrine_of_flame', jugador).lineas.join(' ')).toMatch(/Meditate next to it to learn: fireball/i);
	});

	test('armar una entrada | no crea instancias ni consume el RNG', () => {
		const estado = RNG.obtenerEstado();

		['goblin', 'villager'].forEach((id) => entradaDeLaEnciclopedia('criaturas', id, jugador));
		['short_sword', 'torch', 'bread'].forEach((id) => entradaDeLaEnciclopedia('items', id, jugador));

		expect(RNG.obtenerEstado()).toEqual(estado);
	});

});

describe('la ventana (ENCV-2, ENCV-3)', () => {

	beforeEach(() => {
		['goblin', 'wolf'].forEach((id) => anotar(jugador, 'criaturas', id));
		['short_sword', 'torch', 'bread'].forEach((id) => anotar(jugador, 'items', id));
	});

	test('K | abre la enciclopedia con una pestaña por categoría y cuántas entradas conoce', () => {
		renderizar();

		teclear('K');

		expect(pestaña(/^Creatures \(2\)/)).toHaveAttribute('aria-selected', 'true');
		expect(pestaña(/^Items \(3\)/)).toBeInTheDocument();
		expect(pestaña(/^Effects \(0\)/)).toBeInTheDocument();
		expect(opciones()).toEqual([expect.stringContaining('goblin'), expect.stringContaining('wolf')]);
	});

	test('escribir gob | deja solo al goblin', () => {
		renderizar();
		teclear('K');

		['g', 'o', 'b'].forEach(teclear);

		expect(opciones()).toEqual([expect.stringContaining('goblin')]);
	});

	test('Tab o un clic | cambian de pestaña; las entradas, ordenadas por nombre', () => {
		renderizar();
		teclear('K');

		teclear('Tab');

		expect(pestaña(/^Items/)).toHaveAttribute('aria-selected', 'true');
		expect(opciones()).toEqual([expect.stringContaining('bread'), expect.stringContaining('short sword'), expect.stringContaining('torch')]);

		// Shift+Tab vuelve (MEN-1 de `specs/mejoras-menores.md`).
		fireEvent.keyDown(window, { key: 'Tab', code: 'Tab', shiftKey: true });
		expect(pestaña(/^Creatures/)).toHaveAttribute('aria-selected', 'true');

		fireEvent.click(pestaña(/^Effects/));
		expect(ventana()).toHaveTextContent('You haven\'t seen any yet.');
	});

	test('la entrada resaltada | se ve al lado, con su descripción', () => {
		renderizar();
		teclear('K');

		expect(ventana()).toHaveTextContent(Definiciones.obtener('goblin').descripcion);
	});

	test('abrir la enciclopedia | no consume el turno ni avanza el reloj', () => {
		renderizar();
		const turno = jugador.aiComp.proximoTurno;
		const transcurrido = Tiempo.obtenerTranscurrido();

		teclear('K');

		expect(ventana()).toBeInTheDocument();
		expect(jugador.aiComp.proximoTurno).toBe(turno);
		expect(Tiempo.obtenerTranscurrido()).toBe(transcurrido);
	});

	test('con la partida terminada | se abre igual', () => {
		EventManager.terminarPartida();
		renderizar();

		teclear('K');

		expect(ventana()).toBeInTheDocument();
	});

	test('la ayuda | muestra el comando con su tecla, también reasignada', () => {
		const teclas = (): readonly string[] => seccionesDeLaAyuda().flatMap((seccion) => seccion.lineas)
			.find((linea) => linea.nombre === 'Encyclopedia')?.teclas;
		expect(teclas()).toEqual(['K']);

		usarTeclas({ ...TECLAS_POR_DEFECTO, enciclopedia: ['J'] });

		expect(teclas()).toEqual(['J']);
	});

});

describe('la pestaña Places: las locaciones que conoce', () => {

	const CUEVA = LOCACIONES_DEL_INICIO.find(({ tipo }) => tipo === 'cave').centro;

	beforeEach(() => {
		usarVariantes({ cave: 'flooded_cave' });
		anotar(jugador, 'terrenos', 'dirt_floor');
	});

	afterEach(() => {
		usarVariantes(null);
	});

	function abrirEnPlaces(): void {
		renderizar();
		teclear('K');
		fireEvent.click(pestaña(/^Places/));
	}

	test('sin locaciones conocidas | Places dice que no conoce ninguna; los terrenos y las features van en Terrain', () => {
		abrirEnPlaces();

		expect(pestaña(/^Places \(0\)/)).toHaveAttribute('aria-selected', 'true');
		expect(ventana()).toHaveTextContent('You don\'t know of any yet.');
		expect(opciones()).toEqual([]);

		fireEvent.click(pestaña(/^Terrain \(1\)/));
		expect(opciones()).toEqual([expect.stringContaining('dirt floor')]);
	});

	test('una cueva de oídas | está en Places con su letra del mapa, su descripción, dónde aparece y que oyó de una', () => {
		jugador.rumores = [regionDe(CUEVA)];

		abrirEnPlaces();

		const cueva = RegistroDeLocaciones.obtener('cave');
		expect(pestaña(/^Places \(1\)/)).toBeInTheDocument();
		expect(opciones()).toEqual([`${ cueva.mapa.simbolo } cave`]);
		expect(ventana()).toHaveTextContent(cueva.descripcion);
		expect(ventana()).toHaveTextContent(/Found in: hills, mountains/);
		expect(ventana()).toHaveTextContent('You\'ve heard of one.');
		// Sin saber cuál es su variante, es una cueva más.
		expect(ventana()).not.toHaveTextContent(/flooded/);
	});

	test('si sabe cuál es su variante | la entrada es la de la variante, y dice de qué tipo es', () => {
		jugador.rumores = [regionDe(CUEVA)];
		jugador.variantesConocidas = [regionDe(CUEVA)];

		abrirEnPlaces();

		expect(opciones()).toEqual([expect.stringContaining('flooded cave')]);
		expect(ventana()).toHaveTextContent(RegistroDeLocaciones.variante('flooded_cave').descripcion);
		expect(ventana()).toHaveTextContent('A kind of cave.');
	});

	test('una cueva en la que estuvo | dice que estuvo en una', () => {
		const { lineas } = entradaDeLaEnciclopedia('locaciones', 'cave', jugador, new Map([['cave', { visitadas: 2, rumores: 1 }]]));

		expect(lineas).toContain('You\'ve been to 2.');
		expect(lineas).toContain('You\'ve heard of one more.');
	});

	test('recordar algo cerca del centro de la cueva | la cuenta como visitada', () => {
		jugador.visionComp.memoria = new MemoriaDeTiles([[Mapa.obtenerTile(CUEVA), '.']]);

		expect(entradaDeLaEnciclopedia('locaciones', 'cave', jugador).lineas).toContain('You\'ve been to one.');
	});

});

describe('examinar (ENCV-4, ENCV-6)', () => {

	test('en el modo mirar sobre un goblin, K | abre la enciclopedia en Creatures con el goblin resaltado', () => {
		anotar(jugador, 'criaturas', 'wolf');
		const goblin = actorEn('goblin', 4, 1);
		calcularFOV(jugador);
		renderizar();
		act(() => mirar(goblin.posicion));

		teclear('K');

		expect(pestaña(/^Creatures \(2\)/)).toHaveAttribute('aria-selected', 'true');
		expect(resaltada()).toContain('goblin');
	});

	test('sin actor | el item de arriba; sin items, la feature; sin feature, el terreno', () => {
		tile(3, 1).agregarItem(EntidadFactory.crearItem('branch' as IdEntidad));
		tile(4, 1).feature = EntidadFactory.obtenerDefinicion('campfire' as IdEntidad);
		calcularFOV(jugador);
		renderizar();

		act(() => mirar(tile(3, 1).posicion));
		teclear('K');
		expect(pestaña(/^Items/)).toHaveAttribute('aria-selected', 'true');
		expect(resaltada()).toContain('branch');
		teclear('Escape');

		act(() => mirar(tile(4, 1).posicion));
		teclear('K');
		expect(pestaña(/^Terrain/)).toHaveAttribute('aria-selected', 'true');
		expect(resaltada()).toContain('campfire');
		teclear('Escape');

		act(() => mirar(tile(5, 1).posicion));
		teclear('K');
		expect(resaltada()).toContain('dirt floor');
	});

	test('en un tile que no ve | la consola dice You can\'t see it from here.', () => {
		calcularFOV(jugador);
		renderizar();
		act(() => mirar(obtenerLocal({ x: 40, y: 40, z: 1 })));

		teclear('K');

		expect(useStore.getState().ventana).toBeNull();
		expect(useStore.getState().mensajesConsola[0].texto()).toBe('You can\'t see it from here.');
	});

	test('el sidebar del modo mirar | dice la tecla, también reasignada', () => {
		calcularFOV(jugador);
		renderizar();
		act(() => mirar(jugador.posicion));

		expect(screen.getByText(/K: look it up/)).toBeInTheDocument();

		act(() => usarTeclas({ ...TECLAS_POR_DEFECTO, enciclopedia: ['J'] }));
		act(() => mirar(tile(2, 1).posicion));

		expect(screen.getByText(/J: look it up/)).toBeInTheDocument();
	});

});

describe('los accesos (ENCV-5)', () => {

	test('el menú contextual de un goblin parado en pasto | ofrece Look up the goblin y Look up grass floor, al final', () => {
		tile(2, 1).terreno = EntidadFactory.obtenerDefinicion('grass_floor' as IdEntidad);
		actorEn('goblin', 2, 1);
		calcularFOV(jugador);
		renderizar();

		act(() => PlayerViewController.resolverClickDerecho(tile(2, 1), PUNTO));

		const textos = within(screen.getByRole('dialog')).getAllByRole('option').map((opcion) => opcion.textContent);
		expect(textos.slice(-2)).toEqual(['Look up the goblin', 'Look up grass floor']);

		fireEvent.click(within(screen.getByRole('dialog')).getByRole('option', { name: 'Look up grass floor' }));

		expect(pestaña(/^Terrain/)).toHaveAttribute('aria-selected', 'true');
		expect(resaltada()).toContain('grass floor');
	});

	test('el menú contextual de un tile que no ve | no ofrece buscar', () => {
		calcularFOV(jugador);
		renderizar();

		act(() => PlayerViewController.resolverClickDerecho(Mapa.obtenerTile(obtenerLocal({ x: 40, y: 40, z: 1 })), PUNTO));

		expect(screen.queryByRole('option', { name: /Look up/ })).not.toBeInTheDocument();
	});

	test('el inventario | ofrece Look up entre las acciones del item', () => {
		agregarAlInventario(jugador, EntidadFactory.crearItem('hide' as IdEntidad));
		renderizar();
		teclear('i');
		fireEvent.click(screen.getByRole('option', { name: /hide/ }));

		fireEvent.click(screen.getByRole('option', { name: /Look up/ }));

		expect(pestaña(/^Items/)).toHaveAttribute('aria-selected', 'true');
		expect(resaltada()).toContain('hide');
	});

	test('un clic en un efecto del sidebar | abre su entrada', () => {
		Efectos.aplicar(jugador, 'bleeding');
		useStore.setState({ efectosJugador: [{ id: 'bleeding', nombre: 'bleeding', descripcion: '', perjudicial: true, restante: null }] });
		renderizar();

		fireEvent.click(screen.getByRole('button', { name: /bleeding/ }));

		expect(pestaña(/^Effects/)).toHaveAttribute('aria-selected', 'true');
		expect(resaltada()).toContain('bleeding');
	});

	test('buscar algo que no conoce | lo anota antes de abrirla', () => {
		act(() => abrirEnciclopedia({ categoria: 'terrenos', id: 'old_tree' }));

		expect(conoce(jugador, 'terrenos', 'old_tree')).toBe(true);
	});

});

describe('lo que muestran las ventanas (ENCC-4)', () => {

	test('la ventana de contenedores | anota los items del lugar', () => {
		tile(1, 1).agregarItem(EntidadFactory.crearItem('hide' as IdEntidad));

		act(() => abrirContenedores());

		expect(conoce(jugador, 'items', 'hide')).toBe(true);
	});

	test('un cofre | anota lo de adentro al abrirlo, no antes', () => {
		tile(2, 1).feature = EntidadFactory.obtenerDefinicion('wooden_chest' as IdEntidad);
		tile(2, 1).agregarItem(EntidadFactory.crearItem('iron_ingot' as IdEntidad));
		calcularFOV(jugador);
		expect(conoce(jugador, 'items', 'iron_ingot')).toBe(false);

		act(() => abrirContenedores(tile(2, 1).posicion));

		expect(conoce(jugador, 'items', 'iron_ingot')).toBe(true);
	});

	test('la ventana de comercio | anota lo que vende el mercader', () => {
		const mercader = actorEn('merchant', 2, 1);
		mercader.inventarioComp.items = [];
		agregarAlInventario(mercader, EntidadFactory.crearItem('lantern' as IdEntidad));
		calcularFOV(jugador);

		act(() => abrirComercio(mercader.posicion));

		expect(useStore.getState().ventana?.tipo).toBe('comercio');
		expect(conoce(jugador, 'items', 'lantern')).toBe(true);
	});

});
