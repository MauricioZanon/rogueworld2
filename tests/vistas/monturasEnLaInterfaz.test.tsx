import { act, fireEvent, render, screen, within } from '@testing-library/react';
import React from 'react';
import { MemoryRouter } from 'react-router-dom';
import Acciones from '../../src/entidades/acciones/Acciones';
import Actor from '../../src/entidades/Actor';
import { monedasDe } from '../../src/entidades/comercio';
import EntidadFactory from '../../src/entidades/EntidadFactory';
import { agregarAlInventario } from '../../src/entidades/inventario';
import Mapa from '../../src/mapa/Mapa';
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
import SideBarVC from '../../src/vistas/gamescreen/components/SideBarVC';
import { opcionesDeConversacion } from '../../src/vistas/gamescreen/controllers/conversacion';
import { opcionesDelMenu } from '../../src/vistas/gamescreen/controllers/menuContextual';
import PlayerViewController from '../../src/vistas/gamescreen/controllers/PlayerViewController';
import { TECLAS_POR_DEFECTO, usarTeclas } from '../../src/vistas/gamescreen/controllers/teclas';
import { describirTile } from '../../src/vistas/gamescreen/utils/describirTile';
import { escucharMonturas } from '../../src/vistas/gamescreen/utils/mensajesDeMonturas';
import { sincronizarSidebar } from '../../src/vistas/gamescreen/utils/sincronizarSidebar';
import { soloConPan } from '../inventarioDePrueba';
import { conTodoIluminado } from '../luzDePrueba';
import { actorEn, excavarArea, tile } from '../entidades/AI-states/mapaDePrueba';

conTodoIluminado();

/** Las monturas y los carros en la interfaz (spec `specs/archivo/43-monturas-y-carros.md`, punto 5). En `z = 1`, todo pared salvo lo excavado. */

let jugador: Actor;
let dejarDeEscuchar: () => void;

/** Del más viejo al más nuevo (la consola los guarda al revés). */
function mensajes(): string[] {
	return [...useStore.getState().mensajesConsola].reverse().map((mensaje) => mensaje.getMensaje().map((parte) => parte.texto).join(''));
}

function renderizar(): void {
	capturarTeclado((evento) => PlayerViewController.resolverKeyDown(evento, jest.fn()), { alFondo: true });
	render(
		<MemoryRouter>
			<CapaDeVentanas />
			<SideBarVC />
		</MemoryRouter>
	);
}

function teclear(tecla: string): void {
	act(() => {
		fireEvent.keyDown(window, { key: tecla, code: '' });
	});
}

function clic(destino: Tile): void {
	act(() => PlayerViewController.resolverClick(destino));
}

/** Un caballo del jugador en (x, y), quieto fuera de la cola. */
function caballoEn(x: number, y: number): Actor {
	const caballo = actorEn('horse' as IdEntidad, x, y);
	caballo.dueño = jugador.idInstancia;
	EventManager.quitar(caballo);
	return caballo;
}

beforeEach(() => {
	RNG.setSemilla('monturas en la interfaz');
	Mapa.reiniciar();
	Eventos.reiniciar();
	Tiempo.reiniciar();
	EventManager.reiniciar();
	excavarArea(0, 0, 12, 8);
	jugador = soloConPan(actorEn('player', 4, 4));
	useStore.getState().usarComoPlayer(jugador);
	useStore.setState({ mirada: null, accionPendiente: null, apuntado: null, ventana: null, tooltip: null, mensajesConsola: [], monturaJugador: null });
	calcularFOV(jugador);
	reiniciarTeclado();
	usarTeclas(TECLAS_POR_DEFECTO);
	dejarDeEscuchar = escucharMonturas();
	EventManager.avanzar();
});

afterEach(() => dejarDeEscuchar());

describe('montar y desmontar (MONI-1, MONI-2, MONI-5)', () => {

	test('el clic sobre el caballo propio de al lado | lo monta, y la consola lo dice', () => {
		caballoEn(5, 4);
		calcularFOV(jugador);
		renderizar();

		clic(tile(5, 4));

		expect(jugador.montando?.id).toBe('horse');
		expect(tile(5, 4).actor).toBe(jugador);
		expect(mensajes()).toContain('You mount the horse.');
	});

	test('moverse contra el caballo propio | lo monta', () => {
		caballoEn(5, 4);
		calcularFOV(jugador);
		renderizar();

		teclear('l');

		expect(jugador.montando?.id).toBe('horse');
	});

	test('montado | el menú contextual del propio tile ofrece Dismount, y desmontar lo dice la consola', () => {
		caballoEn(5, 4);
		Acciones.montar(jugador, tile(5, 4));
		calcularFOV(jugador);

		expect(opcionesDelMenu(jugador.posicion).map(({ texto }) => texto)).toContain('Dismount');
		Acciones.desmontar(jugador);
		expect(mensajes()).toEqual(['You mount the horse.', 'You dismount.']);
	});

	test('montado, moverse contra una puerta abierta | la consola dice por qué no', () => {
		caballoEn(5, 4);
		Acciones.montar(jugador, tile(5, 4));
		tile(6, 4).terreno = EntidadFactory.obtenerDefinicion('open_door');
		calcularFOV(jugador);
		renderizar();

		teclear('l');

		expect(mensajes()).toContain('You can\'t ride through the open door.');
		expect(tile(5, 4).actor).toBe(jugador);
	});

	test('el caballo propio | se describe como suyo', () => {
		caballoEn(5, 4);
		calcularFOV(jugador);
		expect(describirTile(tile(5, 4), jugador.visionComp, jugador)[0]).toBe('Horse (fast, yours)');
	});

});

describe('el carro (MONI-1, MONI-5)', () => {

	test('el menú contextual del carro de al lado | ofrece engancharlo; enganchado, soltarlo', () => {
		tile(3, 4).feature = EntidadFactory.obtenerDefinicion('wooden_cart' as IdEntidad);
		calcularFOV(jugador);
		expect(opcionesDelMenu(tile(3, 4).posicion).map(({ texto }) => texto)).toContain('Hitch the wooden cart');

		Acciones.engancharCarro(jugador, tile(3, 4));
		expect(opcionesDelMenu(tile(3, 4).posicion).map(({ texto }) => texto)).toContain('Unhitch the wooden cart');
		Acciones.soltarCarro(jugador);
		expect(mensajes()).toEqual(['You hitch the wooden cart.', 'You unhitch the wooden cart.']);
	});

});

describe('el sidebar (MONI-4)', () => {

	test('montado y con el carro | muestra lo que monta y lo que lleva el carro', () => {
		caballoEn(5, 4);
		Acciones.montar(jugador, tile(5, 4));
		tile(4, 4).feature = EntidadFactory.obtenerDefinicion('wooden_cart' as IdEntidad);
		tile(4, 4).agregarItem(EntidadFactory.crearItem('log' as IdEntidad, 7));
		jugador.arrastrando = { ...tile(4, 4).posicion };
		renderizar();

		act(() => sincronizarSidebar());

		expect(screen.getByText('Riding: horse · Cart: 35/200 kg')).toBeInTheDocument();
	});

	test('a pie y sin carro | no muestra nada', () => {
		renderizar();
		act(() => sincronizarSidebar());
		expect(screen.queryByText(/Riding|Cart:/)).toBeNull();
	});

});

describe('comprar una montura (MONI-3)', () => {

	let mercader: Actor;

	beforeEach(() => {
		mercader = actorEn('merchant' as IdEntidad, 3, 4);
		EventManager.quitar(mercader);
		calcularFOV(jugador);
	});

	test('la conversación con el mercader | ofrece el caballo y la mula con su precio, y sin monedas dice por qué', () => {
		const opciones = opcionesDeConversacion(mercader.posicion).filter(({ id }) => id.startsWith('montura:'));
		expect(opciones.map(({ texto }) => texto)).toEqual(['Buy a horse (225 c)', 'Buy a mule (120 c)']);
		expect(opciones[0].motivo).toBe('You need 225 coins; you have 0.');
	});

	test('elegir Buy a horse | compra el caballo con la ventana abierta, y la consola lo dice', () => {
		agregarAlInventario(jugador, EntidadFactory.crearItem('coin' as IdEntidad, 300));
		useStore.getState().setVentana({ tipo: 'conversacion', posicion: { ...mercader.posicion } });
		renderizar();

		fireEvent.click(within(screen.getByRole('dialog')).getByRole('option', { name: /Buy a horse/ }));

		const caballo = EventManager.obtenerActores().find(({ id }) => id === 'horse');
		expect(caballo?.dueño).toBe(jugador.idInstancia);
		expect(monedasDe(jugador)).toBe(75);
		expect(useStore.getState().ventana?.tipo).toBe('conversacion');
		expect(mensajes()).toContain('You buy a horse for 225 coins.');
	});

});
