import { render, screen } from '@testing-library/react';
import React from 'react';
import { MemoryRouter, Route } from 'react-router-dom';
import Acciones from '../../src/entidades/acciones/Acciones';
import Actor from '../../src/entidades/Actor';
import { RegistroDeRecetas } from '../../src/entidades/crafteo/RegistroDeRecetas';
import Definiciones from '../../src/entidades/Definiciones';
import EntidadFactory from '../../src/entidades/EntidadFactory';
import { agregarAlInventario } from '../../src/entidades/inventario';
import { ESTE } from '../../src/mapa/Direcciones';
import Mapa from '../../src/mapa/Mapa';
import { usarTiempo } from '../../src/mapa/meteorologia/meteorologia';
import { obtenerLocal } from '../../src/mapa/Posicion';
import Tile from '../../src/mapa/Tile';
import { useStore } from '../../src/store/store';
import { IdEntidad } from '../../src/types/types';
import { EventManager } from '../../src/utils/event-manager/eventManager';
import { Eventos } from '../../src/utils/eventos/Eventos';
import { calcularFOV } from '../../src/utils/FOV/FOV';
import { Opciones } from '../../src/utils/opciones/Opciones';
import { reiniciarEstadoDePartida } from '../../src/utils/partida/reiniciarPartida';
import RNG from '../../src/utils/RNG/RNG';
import SideBarVC from '../../src/vistas/gamescreen/components/SideBarVC';
import { moverse, preguntaParaEntrar } from '../../src/vistas/gamescreen/controllers/accionesDelJugador';
import { opcionesDelMenu, tilesParaInteractuar } from '../../src/vistas/gamescreen/controllers/menuContextual';
import { accionesDelLugar } from '../../src/vistas/gamescreen/controllers/menuDeAcciones';
import { detalleDeLaReceta } from '../../src/vistas/gamescreen/controllers/controlCrafteo';
import { Consejos, escucharConsejos } from '../../src/vistas/gamescreen/utils/consejos';
import { climaParaElSidebar } from '../../src/vistas/gamescreen/utils/describirClima';
import { describirParaElJugador } from '../../src/vistas/gamescreen/utils/describirTile';
import { escucharTrampas } from '../../src/vistas/gamescreen/utils/mensajesDeTrampas';
import { sincronizarSidebar } from '../../src/vistas/gamescreen/utils/sincronizarSidebar';
import { conTodoIluminado } from '../luzDePrueba';

conTodoIluminado();

/** El refugio en la interfaz (spec `specs/archivo/56-refugio-y-base.md`, punto 5), en la superficie, con el jugador en (10, 10). */

function tile(x: number, y: number): Tile {
	return Mapa.obtenerTile(obtenerLocal({ x, y, z: 0 }));
}

function poner(x: number, y: number, terreno: string, feature: string | null = null): Tile {
	const elTile = tile(x, y);
	elTile.terreno = Definiciones.obtener(terreno);
	elTile.feature = feature ? Definiciones.obtener(feature) : null;
	return elTile;
}

function darle(id: string, cantidad = 1): void {
	agregarAlInventario(jugador, EntidadFactory.crearItem(id as IdEntidad, cantidad));
}

function mensajes(): string[] {
	return useStore.getState().mensajesConsola.map((mensaje) => mensaje.getMensaje().map((parte) => parte.texto).join(''));
}

let jugador: Actor;
let soltar: (() => void)[];

beforeEach(() => {
	localStorage.clear();
	Opciones.cargar();
	RNG.setSemilla('refugio en la interfaz');
	reiniciarEstadoDePartida();
	Eventos.reiniciar();
	Consejos.reiniciar();
	usarTiempo('despejado');
	for (let x = 5; x <= 15; x++) {
		for (let y = 5; y <= 15; y++) {
			tile(x, y).actor = null;
			poner(x, y, 'dirt_floor');
			[...tile(x, y).items].forEach((item) => tile(x, y).quitarItem(item));
		}
	}
	jugador = EntidadFactory.crearEntidad('player');
	jugador.inventarioComp.items.length = 0;
	tile(10, 10).actor = jugador;
	useStore.getState().usarComoPlayer(jugador);
	useStore.setState({ mirada: null, accionPendiente: null, ventana: null, mensajesConsola: [], climaJugador: null });
	calcularFOV(jugador);
	soltar = [escucharTrampas()];
});

afterEach(() => {
	soltar.forEach((dejar) => dejar());
	usarTiempo(null);
	jest.restoreAllMocks();
});

describe('bajo techo (REFI-1)', () => {

	test('el sidebar | con lluvia, dice (sheltered) y la temperatura de adentro; la nieve o la lluvia siguen afuera', () => {
		usarTiempo('lluvia');
		expect(climaParaElSidebar(jugador).tiempo).toBe('Weather: Rain, 13 °C');
		poner(10, 10, 'wooden_floor');

		const clima = climaParaElSidebar(jugador);
		expect(clima.tiempo).toBe('Weather: Rain (sheltered), 15 °C');
		expect(clima.tituloTiempo).toBe('You\'re under a roof: the weather doesn\'t reach you.');
		expect(clima.tituloAbrigo).toMatch(/^Air 15 °C, warmth [+-]?\d+, roof \+3, fire 0\./);
		expect(clima.habitacion).toBeUndefined();
	});

	test('en una habitación cerrada con una chimenea | Warm room', () => {
		for (let x = 8; x <= 12; x++) {
			for (let y = 8; y <= 12; y++) poner(x, y, x === 8 || x === 12 || y === 8 || y === 12 ? 'masonry_wall' : 'wooden_floor');
		}
		poner(9, 9, 'wooden_floor', 'fireplace');
		sincronizarSidebar();
		render(
			<MemoryRouter initialEntries={ ['/game screen'] }>
				<Route path="/game screen" component={ SideBarVC } />
			</MemoryRouter>
		);

		expect(screen.getByText('Warm room').title).toBe('The fire warms the whole closed room: +12 °C.');
	});

	test('mirar un tile | under a roof', () => {
		poner(11, 10, 'wooden_floor');
		expect(describirParaElJugador(tile(11, 10).posicion, jugador)).toContain('Wooden floor, under a roof');
		expect(describirParaElJugador(tile(9, 10).posicion, jugador)).toContain('Dirt floor');
	});

});

describe('las acciones (REFI-2)', () => {

	test('Bar the door | en el menú contextual, en interactuar y en lo que se puede hacer acá, con la tranca', () => {
		const puerta = poner(11, 10, 'closed_door');
		expect(opcionesDelMenu(puerta.posicion).find(({ texto }) => texto === 'Bar the door').motivo).toBe('You need a door bar.');
		darle('door_bar');

		expect(opcionesDelMenu(puerta.posicion).find(({ texto }) => texto === 'Bar the door').motivo).toBeUndefined();
		expect(tilesParaInteractuar(jugador)).toEqual([puerta]);
		expect(accionesDelLugar(jugador).map(({ texto }) => texto)).toContain('Bar the door (east)');
	});

	test('Reset the snare | igual', () => {
		const lazo = poner(9, 10, 'grass_floor', 'sprung_snare');

		expect(opcionesDelMenu(lazo.posicion).find(({ texto }) => texto === 'Reset the snare').motivo).toBeUndefined();
		expect(tilesParaInteractuar(jugador)).toEqual([lazo]);
		expect(accionesDelLugar(jugador).map(({ texto }) => texto)).toContain('Reset the snare (west)');
	});

	test('entrar al pozo | pregunta antes, con lo que hay', () => {
		const pozo = poner(11, 10, 'dirt_floor', 'spiked_pit');
		EventManager.avanzar();
		moverse(ESTE);

		expect(tile(10, 10).actor).toBe(jugador);
		expect(useStore.getState().ventana).not.toBeNull();
		expect(preguntaParaEntrar(pozo.posicion)).toBe('The pit is full of sharpened stakes. Step in anyway?');
		expect(describirParaElJugador(pozo.posicion, jugador)).toContain('The pit is full of sharpened stakes.');
	});

});

describe('la consola y el consejo (REFI-3, REFI-4)', () => {

	test('trabar, rearmar y lo que cae en un lazo o en un pozo', () => {
		darle('door_bar');
		Acciones.trabar(jugador, poner(11, 10, 'closed_door'));
		const lazo = poner(9, 10, 'grass_floor', 'sprung_snare');
		Acciones.rearmar(jugador, lazo);
		Eventos.emitir('lazoAtrapo', { tile: lazo, presa: Definiciones.obtener('rabbit') });
		poner(10, 13, 'dirt_floor', 'spiked_pit');
		const zombi = EntidadFactory.crearEntidad('zombie');
		tile(9, 13).actor = zombi;
		calcularFOV(jugador);
		Acciones.avanzar(zombi, tile(9, 13), tile(10, 13));

		expect(mensajes()).toEqual([
			'The zombie falls into the spiked pit!', 'Your snare has caught a rabbit.', 'You reset the snare.', 'You bar the door.',
		]);
	});

	test('el jugador que cae | con el daño', () => {
		poner(11, 10, 'dirt_floor', 'spiked_pit');
		Acciones.avanzar(jugador, tile(10, 10), tile(11, 10));
		expect(mensajes()).toContainEqual(expect.stringMatching(/^You fall into the spiked pit: \d damage\.$/));
	});

	test('el primer muro construido | el consejo del techo, una vez', () => {
		soltar.push(escucharConsejos());
		const muro = poner(11, 10, 'wooden_wall');
		const datos = { actor: jugador, receta: RegistroDeRecetas.obtener('wooden_wall'), obtenidos: [], enElSuelo: [], tile: muro };
		const consejo = 'Tip: A roof keeps the rain off. Build one within 3 tiles of a wall.';
		Eventos.emitir('craftear', { ...datos, tile: poner(9, 10, 'closed_door') });
		expect(Consejos.enLaFila()).not.toContain('techo');

		Eventos.emitir('craftear', datos);
		Eventos.emitir('craftear', datos);
		expect(Consejos.enLaFila().filter((id) => id === 'techo')).toHaveLength(1);
		for (let i = 0; i < 5; i++) Consejos.alEmpezarElTurno(jugador);
		expect(mensajes()).toContain(consejo);
	});

});

describe('la pantalla de crafteo', () => {

	test.each([
		['roof', 'Built over the floor of a tile next to you, within 3 tiles of a wall or another roof.'],
		['fireplace', 'Built on a free tile next to you, against a wall.'],
		['snare', 'Every 12 hours it has a 30% chance to catch a rabbit, if any live around it.'],
		['spiked_pit', 'Whoever falls in takes 2–8 damage in a leg and loses 3 turns. Beasts and the undead don\'t see it.'],
		['plank_floor', 'It has no roof.'],
	])('%s | %s', (receta, linea) => {
		expect(detalleDeLaReceta(jugador, RegistroDeRecetas.obtener(receta))).toContain(linea);
	});

});
