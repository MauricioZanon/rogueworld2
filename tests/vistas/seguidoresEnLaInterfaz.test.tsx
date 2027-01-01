import { act, fireEvent, render, screen } from '@testing-library/react';
import React from 'react';
import { MemoryRouter } from 'react-router-dom';
import Acciones from '../../src/entidades/acciones/Acciones';
import Actor from '../../src/entidades/Actor';
import EntidadFactory from '../../src/entidades/EntidadFactory';
import { itemEn } from '../../src/entidades/equipo';
import { agregarAlInventario } from '../../src/entidades/inventario';
import { fijarLealtad, unirSinReglas } from '../../src/entidades/debug/seguidores';
import { reputacionCon } from '../../src/entidades/reputacion';
import { cambiarLealtad, jefeDe, ordenar } from '../../src/entidades/seguidores';
import { cobrarYComer } from '../../src/entidades/sustento';
import Tile from '../../src/mapa/Tile';
import { useStore } from '../../src/store/store';
import { EventManager } from '../../src/utils/event-manager/eventManager';
import { calcularFOV } from '../../src/utils/FOV/FOV';
import { Tiempo } from '../../src/utils/tiempo/Tiempo';
import { reiniciarTeclado, capturarTeclado } from '../../src/vistas/componentes/teclado';
import CapaDeVentanas from '../../src/vistas/gamescreen/components/CapaDeVentanas';
import SideBarVC from '../../src/vistas/gamescreen/components/SideBarVC';
import { hacerAccionPorDefecto } from '../../src/vistas/gamescreen/controllers/accionesDelJugador';
import { abrirContenedores, pasarAlInventario, pasarAlLugar } from '../../src/vistas/gamescreen/controllers/controlContenedores';
import { celdaDelMapa, conocimientoDelMapa, describirChunk } from '../../src/vistas/gamescreen/controllers/controlMapa';
import { abrirConversacion, elegirEnConversacion, opcionesDeConversacion } from '../../src/vistas/gamescreen/controllers/conversacion';
import { elegirDelMenu, opcionesDelMenu } from '../../src/vistas/gamescreen/controllers/menuContextual';
import PlayerViewController from '../../src/vistas/gamescreen/controllers/PlayerViewController';
import { TECLAS_POR_DEFECTO, usarTeclas } from '../../src/vistas/gamescreen/controllers/teclas';
import { bordesDeSeguidores } from '../../src/vistas/gamescreen/utils/bordesDeSeguidores';
import { describirSeguidor } from '../../src/vistas/gamescreen/utils/describirSeguidor';
import { describirTile } from '../../src/vistas/gamescreen/utils/describirTile';
import { escucharSeguidores } from '../../src/vistas/gamescreen/utils/mensajesDeSeguidores';
import { sincronizarSidebar } from '../../src/vistas/gamescreen/utils/sincronizarSidebar';
import { conTodoIluminado } from '../luzDePrueba';
import { tile } from '../entidades/AI-states/mapaDePrueba';
import { alguienEn, conMonedas, mundoConJugador, seguidorEn } from '../entidades/seguidores/grupoDePrueba';

conTodoIluminado();

/** Los seguidores en la interfaz (punto 6 de `specs/archivo/66-seguidores.md`). El jugador empieza en (5, 5). */

let jugador: Actor;
let dejarDeEscuchar: () => void;

function mensajes(): string[] {
	return [...useStore.getState().mensajesConsola].reverse().map((mensaje) => mensaje.getMensaje().map((parte) => parte.texto).join(''));
}

function renderizar(): void {
	capturarTeclado((evento) => PlayerViewController.resolverKeyDown(evento, jest.fn()), { alFondo: true });
	render(<MemoryRouter><CapaDeVentanas /><SideBarVC /></MemoryRouter>);
}

function teclear(tecla: string): void {
	act(() => {
		fireEvent.keyDown(window, { key: tecla, code: '', shiftKey: /^[A-Z]$/.test(tecla) });
	});
}

function clic(destino: Tile): void {
	act(() => PlayerViewController.resolverClick(destino));
}

const textos = (x: number, y: number): unknown[] => opcionesDelMenu(tile(x, y).posicion).map(({ texto }) => texto);

function oda(x = 6, y = 5): Actor {
	const actor = seguidorEn(jugador, 'mercenary', x, y);
	Object.assign(actor, { nombrePropio: 'Oda' });
	calcularFOV(jugador);
	return actor;
}

beforeEach(() => {
	jugador = mundoConJugador();
	useStore.getState().usarComoPlayer(jugador);
	useStore.setState({ mirada: null, accionPendiente: null, apuntado: null, ventana: null, tooltip: null, mensajesConsola: [], seguidoresJugador: [] });
	reiniciarTeclado();
	usarTeclas(TECLAS_POR_DEFECTO);
	dejarDeEscuchar = escucharSeguidores();
	EventManager.avanzar();
});

afterEach(() => dejarDeEscuchar());

describe('las órdenes (SEI-1)', () => {
	test('O sin seguidores | lo dice la consola', () => {
		renderizar();
		teclear('O');
		expect(useStore.getState().ventana).toBeNull();
		expect(mensajes()).toContain('You have no companions.');
	});

	test('O y 2 | lo dejan esperando sin gastar un turno', () => {
		const mercenario = oda();
		renderizar();
		const turno = EventManager.turnoDelJugador();
		teclear('O');
		teclear('2');
		expect(mercenario.seguidor.orden).toBe('esperar');
		expect(EventManager.turnoDelJugador()).toBe(turno);
		expect(useStore.getState().ventana).toBeNull();
	});

	test('con dos, Tab elige al otro, y 5 los llama a todos', () => {
		const mercenario = oda();
		const sabueso = seguidorEn(jugador, 'hound', 4, 5);
		renderizar();
		teclear('O');
		teclear('Tab');
		// Ida y vuelta (MEN-1 de `specs/mejoras-menores.md`).
		fireEvent.keyDown(window, { key: 'Tab', code: 'Tab', shiftKey: true });
		teclear('Tab');
		teclear('3');
		expect([mercenario, sabueso].map(({ seguidor }) => seguidor.orden)).toEqual(['seguir', 'proteger']);
		teclear('O');
		teclear('5');
		expect([mercenario, sabueso].map(({ seguidor }) => seguidor.orden)).toEqual(['seguir', 'seguir']);
	});

	test('Attack pasa al modo apuntar, y confirmar lo manda contra el elegido', () => {
		const mercenario = oda();
		const goblin = alguienEn('goblin', 9, 5);
		calcularFOV(jugador);
		renderizar();
		teclear('O');
		teclear('4');
		expect(useStore.getState().apuntado).toMatchObject({ tipo: 'orden', titulo: 'Sending Oda' });
		teclear('Enter');
		expect(mercenario.seguidor).toMatchObject({ orden: 'atacar', objetivo: goblin.idInstancia });
	});

	test('contra un neutral, antes pide confirmación', () => {
		const mercenario = oda();
		alguienEn('villager', 7, 5);
		calcularFOV(jugador);
		elegirDelMenu(tile(7, 5).posicion, 'ordenAtacar');
		expect(useStore.getState().ventana).toMatchObject({ tipo: 'atacarNeutral', pregunta: 'Order an attack on the villager? The villagers will turn hostile.' });
		expect(mercenario.seguidor.orden).toBe('seguir');
	});

	test('demasiado lejos no oye', () => {
		oda(28, 5);
		renderizar();
		teclear('O');
		expect(screen.getByRole('option', { name: /Wait here/ }).getAttribute('aria-disabled')).toBe('true');
	});
});

describe('el menú y el clic (SEI-2)', () => {
	test('sobre un seguidor | cambiar de lugar, hablar, pasarse cosas, las órdenes y despedirlo', () => {
		oda();
		expect(textos(6, 5)).toEqual(expect.arrayContaining(['Swap places with Oda', 'Talk to the mercenary', 'Trade items', 'Wait here', 'Follow me', 'Dismiss Oda']));
		expect(opcionesDelMenu(tile(6, 5).posicion).find(({ id }) => id === 'atacar').motivo).toBe('That\'s your companion.');
	});

	test('sobre un enemigo | Order: attack, solo con seguidores', () => {
		alguienEn('goblin', 9, 5);
		calcularFOV(jugador);
		expect(textos(9, 5)).not.toContain('Order: attack');
		oda();
		expect(textos(9, 5)).toContain('Order: attack');
	});

	test('el clic sobre él y moverse contra él | cambian de lugar', () => {
		const mercenario = oda();
		ordenar(mercenario, 'esperar');
		clic(tile(6, 5));
		expect(tile(6, 5).actor).toBe(jugador);
		expect(tile(5, 5).actor).toBe(mercenario);
		EventManager.avanzar();
		renderizar();
		teclear('h');
		expect(tile(5, 5).actor).toBe(jugador);
		expect(useStore.getState().ventana).toBeNull();
	});

	test('Dismiss | lo despide', () => {
		const mercenario = oda();
		elegirDelMenu(tile(6, 5).posicion, 'despedir');
		expect(jefeDe(mercenario)).toBeUndefined();
		expect(mensajes()).toContain('You part ways with Oda.');
	});

	test('un cautivo atado | el clic lo suelta; un sabueso sin carne, dice qué falta', () => {
		const cautivo = alguienEn('captive', 6, 5);
		cautivo.atado = true;
		const sabueso = alguienEn('hound', 4, 5);
		sabueso.atado = true;
		calcularFOV(jugador);
		expect(textos(6, 5)).toContain('Free the captive');
		expect(textos(6, 5)).not.toContain('Talk to the captive');
		expect(describirTile(tile(6, 5), jugador.visionComp, jugador)[0]).toMatch(/tied up/);
		hacerAccionPorDefecto(tile(6, 5));
		expect(jugador.actividad?.id).toBe('liberar');
		expect(textos(4, 5)).toContain('Feed the hound');
	});
});

describe('la conversación (SEC-3, SEC-5)', () => {
	test('Hire con el precio y el sueldo | lo contrata', () => {
		conMonedas(jugador, 100);
		const mercenario = alguienEn('mercenary', 6, 5);
		calcularFOV(jugador);
		abrirConversacion(mercenario.posicion);
		expect(opcionesDeConversacion(mercenario.posicion).find(({ id }) => id === 'contratar')).toMatchObject({ texto: 'Hire (60 c, then 10 c a day)', motivo: undefined });
		elegirEnConversacion(mercenario.posicion, 'contratar');
		expect(jefeDe(mercenario)).toBe(jugador);
		expect(opcionesDeConversacion(mercenario.posicion).map(({ id }) => id)).not.toContain('contratar');
	});

	test('un cautivo libre | Come with me o Go home', () => {
		const cautivo = alguienEn('captive', 6, 5);
		calcularFOV(jugador);
		expect(opcionesDeConversacion(cautivo.posicion).map(({ texto }) => texto)).toEqual(expect.arrayContaining(['Come with me', 'Go home']));
		abrirConversacion(cautivo.posicion);
		elegirEnConversacion(cautivo.posicion, 'aCasa');
		expect(cautivo.vuelve?.premio).toBe(true);
		expect(useStore.getState().ventana).toBeNull();
	});
});

describe('pasarse cosas (SEL-5)', () => {
	test('Trade items | es un lugar más de la pantalla, con lo suyo deshabilitado', () => {
		const mercenario = oda();
		const espada = EntidadFactory.crearItem('rusty_dagger');
		agregarAlInventario(jugador, espada);
		elegirDelMenu(tile(6, 5).posicion, 'intercambiar');
		const { ventana } = useStore.getState();
		if (ventana?.tipo !== 'contenedores') throw new Error('No se abrió la pantalla');
		const lugar = ventana.lugares[ventana.elegido];
		expect(lugar).toMatchObject({ pestaña: 'Oda', titulo: 'Oda, mercenary', seguidor: mercenario.idInstancia });
		expect(lugar.items.every(({ motivo }) => motivo === 'That\'s theirs.')).toBe(true);
		expect(lugar.items.map(({ nombre }) => nombre)).toContain(`${ itemEn(mercenario, 'manoPrincipal').nombreConCantidad() } (worn)`);
		pasarAlLugar(jugador.inventarioComp.items.indexOf(espada));
		expect(mercenario.inventarioComp.items).toContain(espada);
		expect(mensajes()).toContain('You give Oda rusty dagger.');
		pasarAlInventario(mercenario.inventarioComp.items.indexOf(espada));
		expect(jugador.inventarioComp.items).toContain(espada);
	});

	test('sin elegirlo, empieza en el tile propio', () => {
		oda();
		abrirContenedores();
		const { ventana } = useStore.getState();
		expect(ventana).toMatchObject({ tipo: 'contenedores', elegido: 0 });
	});
});

describe('el sidebar, la consola y el mapa (SEI-3 a SEI-6)', () => {
	test('Companions | una línea por cada uno, y en el title la lealtad, el sueldo y si comió', () => {
		const mercenario = oda();
		renderizar();
		act(() => sincronizarSidebar());
		const { actual } = mercenario.statsComp.salud;
		const linea = screen.getByText(`Oda, mercenary: ${ Math.ceil(actual) }/${ Math.ceil(actual) }, following`);
		expect(linea.title).toBe('Loyalty: content. Costs 10 coins a day. Has eaten.');
		cambiarLealtad(mercenario, -35);
		expect(describirSeguidor(mercenario).titulo).toMatch(/about to leave/);
	});

	test('lo que dice la consola', () => {
		const mercenario = oda();
		jugador.inventarioComp.items = [];
		mercenario.inventarioComp.items = [];
		Tiempo.avanzar(24 * 3_600_000);
		cobrarYComer(mercenario);
		mercenario.statsComp.salud.actual = 3;
		Acciones.esperar(jugador);
		EventManager.accionDelJugador((yo) => Acciones.esperar(yo));
		EventManager.avanzar();
		cambiarLealtad(mercenario, -100);
		expect(mensajes()).toEqual(expect.arrayContaining(['You can\'t pay Oda today.', 'Oda goes hungry.', 'Oda is badly hurt.', 'Oda has had enough. They leave.']));
	});

	test('el borde, y Your companion al mirarlo', () => {
		const mercenario = oda();
		expect(bordesDeSeguidores(jugador)).toEqual([mercenario.posicion]);
		expect(describirTile(tile(6, 5), jugador.visionComp, jugador)).toContain('Your companion');
	});

	test('con uno esperando en otro chunk | el mapa muestra & y su nombre en la descripción', () => {
		const mercenario = oda();
		ordenar(mercenario, 'esperar');
		mercenario.posicion = { ...mercenario.posicion, cx: mercenario.posicion.cx + 3, cz: 2 };
		const conocimiento = conocimientoDelMapa(jugador);
		const punto = { cx: mercenario.posicion.cx, cy: mercenario.posicion.cy };
		expect(celdaDelMapa(jugador, conocimiento, punto).simbolo).toBe('&');
		expect(describirChunk(jugador, conocimiento, punto)).toContain('Oda is waiting here, at depth 2.');
	});

	test('el debug une a cualquiera y le fija la lealtad', () => {
		const goblin = alguienEn('goblin', 9, 5);
		unirSinReglas(goblin, jugador);
		expect(jefeDe(goblin)).toBe(jugador);
		fijarLealtad(goblin, 12);
		expect(goblin.seguidor.lealtad).toBe(12);
		expect(reputacionCon(jugador, 'goblins')).toBeLessThan(0);
	});
});
