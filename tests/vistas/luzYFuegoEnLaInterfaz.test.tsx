import { act, fireEvent, render, screen } from '@testing-library/react';
import React from 'react';
import { MemoryRouter, Route } from 'react-router-dom';
import Actor from '../../src/entidades/Actor';
import { Efectos } from '../../src/entidades/efectos/Efectos';
import EntidadFactory from '../../src/entidades/EntidadFactory';
import { EFECTO_DE_QUEMADURA, Fuego } from '../../src/entidades/fuego/Fuego';
import { agregarAlInventario } from '../../src/entidades/inventario';
import Item from '../../src/entidades/Item';
import { encenderLuz, luzEncendida } from '../../src/entidades/luces';
import Mapa from '../../src/mapa/Mapa';
import { obtenerLocal } from '../../src/mapa/Posicion';
import Tile from '../../src/mapa/Tile';
import { IdEntidad } from '../../src/types/types';
import { useStore } from '../../src/store/store';
import { EventManager } from '../../src/utils/event-manager/eventManager';
import { Eventos } from '../../src/utils/eventos/Eventos';
import { calcularFOV } from '../../src/utils/FOV/FOV';
import { usarLuzNatural } from '../../src/utils/FOV/luz';
import RNG from '../../src/utils/RNG/RNG';
import { capturarTeclado, reiniciarTeclado } from '../../src/vistas/componentes/teclado';
import CapaDeVentanas from '../../src/vistas/gamescreen/components/CapaDeVentanas';
import { motivosDelMenuDeAcciones } from '../../src/vistas/gamescreen/controllers/menuDeAcciones';
import { opcionesDelMenu } from '../../src/vistas/gamescreen/controllers/menuContextual';
import PlayerViewController from '../../src/vistas/gamescreen/controllers/PlayerViewController';
import { avanzarElJuego } from '../../src/vistas/gamescreen/utils/avanzarElJuego';
import { describirItem } from '../../src/vistas/gamescreen/utils/describirItem';
import { luzParaElSidebar } from '../../src/vistas/gamescreen/utils/describirLuz';
import { escucharLuces } from '../../src/vistas/gamescreen/utils/mensajesDeLuz';
import { sincronizarSidebar } from '../../src/vistas/gamescreen/utils/sincronizarSidebar';
import { conTodoIluminado } from '../luzDePrueba';

conTodoIluminado();

/** La luz y el fuego en la interfaz (spec `specs/archivo/luz-y-fuego.md`, punto 5). En `z = 1`, todo pared salvo lo excavado. */

function tile(x: number, y: number): Tile {
	return Mapa.obtenerTile(obtenerLocal({ x, y, z: 1 }));
}

function pasto(x: number, y: number): Tile {
	const elTile = tile(x, y);
	elTile.terreno = EntidadFactory.obtenerDefinicion('piso_pasto');
	return elTile;
}

function darle(id: IdEntidad, cantidad = 1): Item {
	return agregarAlInventario(jugador, EntidadFactory.crearItem(id, cantidad));
}

let jugador: Actor;
let dejarDeEscuchar: () => void;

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

/** Le devuelve el turno al jugador, que es el único en la cola. */
function suTurno(): void {
	EventManager.avanzar();
}

beforeEach(() => {
	RNG.setSemilla('luz en la interfaz');
	Mapa.reiniciar();
	Eventos.reiniciar();
	for (let x = 0; x <= 8; x++) {
		for (let y = 0; y <= 8; y++) {
			tile(x, y).terreno = EntidadFactory.obtenerDefinicion('piso_tierra');
			tile(x, y).actor = null;
		}
	}
	EventManager.reiniciar();
	jugador = EntidadFactory.crearEntidad('jugador');
	jugador.inventarioComp.items.length = 0;
	tile(4, 4).actor = jugador;
	useStore.getState().usarComoPlayer(jugador);
	useStore.setState({ mirada: null, accionPendiente: null, ventana: null, mensajesConsola: [], luzJugador: null });
	calcularFOV(jugador);
	reiniciarTeclado();
	dejarDeEscuchar = escucharLuces();
});

afterEach(() => {
	dejarDeEscuchar();
});

describe('encender y apagar con L (LUZI-2)', () => {

	test('con una antorcha y un yesquero | L la enciende; otra vez, la apaga; la consola lo dice', () => {
		renderizar();
		darle('yesquero');
		const antorcha = darle('antorcha');

		teclear('L');
		expect(luzEncendida(jugador)).toBe(antorcha);
		expect(ultimoMensaje()).toBe('You light the torch.');

		suTurno();
		teclear('L');
		expect(luzEncendida(jugador)).toBeUndefined();
		expect(ultimoMensaje()).toBe('You put out the torch.');
	});

	test('sin luces | el motivo en la consola y en la barra, sin consumir el turno', () => {
		renderizar();
		const turno = jugador.aiComp.proximoTurno;

		teclear('L');

		expect(ultimoMensaje()).toBe('You have no light source.');
		expect(motivosDelMenuDeAcciones().luz).toBe('You have no light source.');
		expect(jugador.aiComp.proximoTurno).toBe(turno);
	});

	test('una antorcha sin nada para encenderla | el motivo lo dice', () => {
		renderizar();
		darle('antorcha');

		teclear('L');

		expect(ultimoMensaje()).toBe('You have nothing to light it with.');
		expect(motivosDelMenuDeAcciones().luz).toBe('You have nothing to light it with.');
	});

});

describe('prender fuego con F (LUZI-3)', () => {

	test('al lado del pasto con la antorcha encendida | lo prende y la consola lo dice', () => {
		renderizar();
		darle('yesquero');
		encenderLuz(jugador, darle('antorcha'));
		const elPasto = pasto(5, 4);

		teclear('F');

		expect(Fuego.estaArdiendo(elPasto)).toBe(true);
		expect(ultimoMensaje()).toBe('You set fire to the grass floor.');
	});

	test('con dos tiles que pueden arder | pregunta la dirección y prende el elegido', () => {
		renderizar();
		darle('yesquero');
		const este = pasto(5, 4);
		const oeste = pasto(3, 4);

		teclear('F');
		expect(useStore.getState().accionPendiente?.pregunta).toBe('Set fire in which direction?');
		teclear('Numpad4');

		expect(Fuego.estaArdiendo(oeste)).toBe(true);
		expect(Fuego.estaArdiendo(este)).toBe(false);
		expect(useStore.getState().accionPendiente).toBeNull();
	});

	test('sin nada que arda al lado | lo dice; con pasto y sin nada para encender, también', () => {
		renderizar();
		teclear('F');
		expect(ultimoMensaje()).toBe('There\'s nothing to burn next to you.');

		pasto(5, 4);
		teclear('F');
		expect(ultimoMensaje()).toBe('You have nothing to light it with.');
	});

	test('el menú contextual | ofrece prenderle fuego al pasto de al lado, con su tecla', () => {
		darle('yesquero');
		const elPasto = pasto(5, 4);
		calcularFOV(jugador);

		const opcion = opcionesDelMenu(elPasto.posicion).find((posible) => posible.id === 'incendiar');

		expect(opcion).toMatchObject({ texto: 'Set fire to the grass floor', teclas: ['F'] });
		expect(opcion.motivo).toBeUndefined();
	});

});

describe('entrar al fuego (LUZI-4)', () => {

	let fuego: Tile;

	beforeEach(() => {
		fuego = pasto(5, 4);
		Fuego.prender(fuego);
		calcularFOV(jugador);
	});

	test('moverse al fuego | abre la confirmación; cancelar no consume el turno', () => {
		renderizar();
		const turno = jugador.aiComp.proximoTurno;

		teclear('Numpad6');
		expect(screen.getByText('Walk into the fire?')).toBeInTheDocument();
		teclear('Escape');

		expect(useStore.getState().ventana).toBeNull();
		expect(tile(4, 4).actor).toBe(jugador);
		expect(jugador.aiComp.proximoTurno).toBe(turno);
	});

	test('moverse al fuego y aceptar | entra y queda quemado', () => {
		renderizar();

		teclear('Numpad6');
		teclear('Enter');

		expect(fuego.actor).toBe(jugador);
		expect(Efectos.tiene(jugador, EFECTO_DE_QUEMADURA)).toBe(true);
	});

	test('un clic en el fuego | también pregunta; aceptar camina hasta ahí', () => {
		renderizar();

		act(() => PlayerViewController.resolverClick(fuego));
		expect(useStore.getState().ventana).toMatchObject({ tipo: 'entrarAlFuego', accion: 'caminar' });
		teclear('Enter');
		avanzarElJuego();

		expect(fuego.actor).toBe(jugador);
	});

});

describe('el inventario y los nombres (LUZI-5)', () => {

	test('las luces dicen su estado en el nombre', () => {
		const antorcha = darle('antorcha');
		const farol = darle('farol');
		expect(antorcha.nombreConCantidad()).toBe('torch');

		farol.restante = 0;
		expect(farol.nombreConCantidad()).toBe('lantern (empty)');
		antorcha.restante = 52 * 60_000;
		expect(antorcha.nombreConCantidad()).toBe('torch (52 min)');
		antorcha.encendida = true;
		expect(antorcha.nombreConCantidad()).toBe('torch (lit, 52 min)');
	});

	test('describirItem | el radio, lo que dura, con qué se recarga y si prende fuego', () => {
		const farol = darle('farol');
		farol.restante = 30 * 60_000;
		expect(describirItem(farol)).toEqual(expect.arrayContaining([
			'Light: radius 7, lasts 4 h.',
			'Fuel left: 30 min.',
			'Refill with flasks of lamp oil.',
		]));
		expect(describirItem(darle('antorcha'))).toContain('While lit, it can set things on fire.');
		expect(describirItem(darle('yesquero'))).toContain('Lights torches, lanterns and fires.');
	});

	test('en el inventario | una antorcha ofrece Light; un farol vacío, también Refill con su motivo', () => {
		renderizar();
		darle('yesquero');
		const farol = darle('farol');
		farol.restante = 0;
		darle('antorcha');

		teclear('i');
		fireEvent.click(screen.getByRole('option', { name: /lantern \(empty\)/ }));

		expect(screen.getByRole('option', { name: /Light/ })).toHaveAttribute('aria-disabled', 'true');
		expect(screen.getByRole('option', { name: /Refill/ })).toHaveAttribute('aria-disabled', 'true');
	});

	test('en el inventario | elegir Light en la antorcha la enciende y cierra la ventana', () => {
		renderizar();
		darle('yesquero');
		const antorcha = darle('antorcha');

		teclear('i');
		fireEvent.click(screen.getByRole('option', { name: /torch/ }));
		fireEvent.click(screen.getByRole('option', { name: /Light/ }));

		expect(luzEncendida(jugador)).toBe(antorcha);
		expect(useStore.getState().ventana).toBeNull();
	});

});

describe('la luz en el sidebar (LUZI-6)', () => {

	test('bajo tierra sin antorcha | Light: dark, con lo que se ve en el title', () => {
		usarLuzNatural(() => 0);

		sincronizarSidebar();

		expect(useStore.getState().luzJugador).toEqual({ texto: 'Light: dark', titulo: 'Without light you only see 1 tile around you.' });
	});

	test('con la antorcha encendida | Light: torch (1 h); con lo que ilumina en el title', () => {
		usarLuzNatural(() => 0);
		darle('yesquero');
		encenderLuz(jugador, darle('antorcha'));

		expect(luzParaElSidebar(jugador)).toEqual({ texto: 'Light: torch (1 h)', titulo: 'Your torch lights 5 tiles around you.' });
	});

	test('de día | Light: daylight; al lado de una fogata, de noche, Light: lit', () => {
		expect(luzParaElSidebar(jugador).texto).toBe('Light: daylight');

		usarLuzNatural(() => 0);
		tile(5, 5).feature = EntidadFactory.obtenerDefinicion('fogata');
		expect(luzParaElSidebar(jugador).texto).toBe('Light: lit');
	});

});

describe('los avisos de la consola (LUZI-7)', () => {

	test('una antorcha que se agota | avisa a los 5 minutos y al terminarse', () => {
		darle('yesquero');
		const antorcha = darle('antorcha');
		encenderLuz(jugador, antorcha);
		antorcha.restante = 5 * 60_000 + 1000;

		Eventos.emitir('luzPorAgotarse', { actor: jugador, item: antorcha });
		expect(ultimoMensaje()).toBe('Your torch will burn out soon.');
		Eventos.emitir('luzAgotada', { actor: jugador, item: antorcha, consumida: true });
		expect(ultimoMensaje()).toBe('Your torch burns out.');
	});

	test('de otro actor | no hay mensaje', () => {
		const goblin = EntidadFactory.crearEntidad('goblin');
		Eventos.emitir('apagar', { actor: goblin, item: EntidadFactory.crearItem('antorcha') });
		expect(ultimoMensaje()).toBeUndefined();
	});

});
