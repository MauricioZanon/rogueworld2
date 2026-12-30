import { act, fireEvent, render, screen } from '@testing-library/react';
import React from 'react';
import { MemoryRouter } from 'react-router-dom';
import Actor from '../../src/entidades/Actor';
import { corre } from '../../src/entidades/correr';
import EntidadFactory from '../../src/entidades/EntidadFactory';
import { ponerEquipo } from '../../src/entidades/equipo';
import { agregarAlInventario } from '../../src/entidades/inventario';
import { andaSigiloso, cambiarSigilo } from '../../src/entidades/sigilo';
import { fijarStamina, gastarStamina } from '../../src/entidades/stamina';
import Mapa from '../../src/mapa/Mapa';
import { useStore } from '../../src/store/store';
import { IdEntidad } from '../../src/types/types';
import { EventManager } from '../../src/utils/event-manager/eventManager';
import { Eventos } from '../../src/utils/eventos/Eventos';
import { calcularFOV } from '../../src/utils/FOV/FOV';
import { usarLuzNatural } from '../../src/utils/FOV/luz';
import { Opciones } from '../../src/utils/opciones/Opciones';
import RNG from '../../src/utils/RNG/RNG';
import { Tiempo } from '../../src/utils/tiempo/Tiempo';
import { capturarTeclado, reiniciarTeclado } from '../../src/vistas/componentes/teclado';
import CapaDeVentanas from '../../src/vistas/gamescreen/components/CapaDeVentanas';
import SideBarVC from '../../src/vistas/gamescreen/components/SideBarVC';
import PlayerViewController from '../../src/vistas/gamescreen/controllers/PlayerViewController';
import { TECLAS_POR_DEFECTO, usarTeclas } from '../../src/vistas/gamescreen/controllers/teclas';
import { Consejos, escucharConsejos } from '../../src/vistas/gamescreen/utils/consejos';
import { describirTile } from '../../src/vistas/gamescreen/utils/describirTile';
import { entradaDeLaEnciclopedia } from '../../src/vistas/gamescreen/utils/entradaDeLaEnciclopedia';
import { vistaDelPersonaje } from '../../src/vistas/gamescreen/utils/describirPersonaje';
import { escucharCorrer } from '../../src/vistas/gamescreen/utils/mensajesDeCorrer';
import { escucharEfectos } from '../../src/vistas/gamescreen/utils/mensajesDeEfectos';
import { sincronizarSidebar } from '../../src/vistas/gamescreen/utils/sincronizarSidebar';
import { actorEn, excavarArea, tile } from '../entidades/AI-states/mapaDePrueba';

/** La stamina, el encumbrance, correr y la velocidad en la interfaz (spec `specs/archivo/49-stamina-encumbrance-y-velocidad.md`, punto 6). */

let jugador: Actor;
let dejarDeEscuchar: (() => void)[];

function mensajes(): string[] {
	return [...useStore.getState().mensajesConsola].reverse().map((mensaje) => mensaje.texto());
}

function renderizar(): void {
	capturarTeclado((evento) => PlayerViewController.resolverKeyDown(evento, jest.fn()), { alFondo: true });
	render(
		<MemoryRouter>
			<CapaDeVentanas />
			<SideBarVC />
		</MemoryRouter>
	);
	sincronizar();
}

/** Lo que hace el game loop en cada frame. */
function sincronizar(): void {
	act(() => sincronizarSidebar());
}

function teclear(tecla: string): void {
	act(() => {
		fireEvent.keyDown(window, { key: tecla, code: '', shiftKey: tecla !== tecla.toLowerCase() });
	});
	sincronizar();
}

/** El jugador carga justo esos kg, en piedras de medio kg. */
function cargar(kg: number): void {
	jugador.inventarioComp.items = [];
	jugador.inventarioComp.equipo = {};
	agregarAlInventario(jugador, EntidadFactory.crearItem('stone', kg * 2));
}

function botonDeCorrer(): HTMLElement {
	return screen.getByRole('button', { name: /Run: (on|off)/ });
}

beforeEach(() => {
	localStorage.clear();
	Opciones.cargar();
	RNG.setSemilla('stamina en la interfaz');
	Mapa.reiniciar();
	Eventos.reiniciar();
	Tiempo.reiniciar();
	usarLuzNatural(() => 1);
	excavarArea(0, 0, 10, 8);
	EventManager.reiniciar();
	Consejos.reiniciar();
	jugador = EntidadFactory.crearEntidad('player');
	tile(4, 4).actor = jugador;
	useStore.getState().usarComoPlayer(jugador);
	useStore.setState({ mirada: null, accionPendiente: null, apuntado: null, ventana: null, tooltip: null, mensajesConsola: [], partidaTerminada: false });
	calcularFOV(jugador);
	reiniciarTeclado();
	usarTeclas(TECLAS_POR_DEFECTO);
	dejarDeEscuchar = [escucharCorrer(), escucharEfectos(), escucharConsejos()];
	EventManager.avanzar();
});

afterEach(() => {
	dejarDeEscuchar.forEach((dejar) => dejar());
	usarLuzNatural(null);
});

describe('el sidebar (STMI-1)', () => {

	test('la stamina | con su explicación, y Winded al bajar del 25 %, Spent en 0', () => {
		renderizar();
		expect(screen.getByText(/^Stamina 60 \/ 60$/)).toHaveAttribute('title', expect.stringContaining('Recovers 3 per second'));

		fijarStamina(jugador, 34);
		sincronizar();
		expect(screen.getByText(/^Stamina 34 \/ 60$/)).toBeInTheDocument();
		expect(screen.queryByText('Winded')).toBeNull();

		fijarStamina(jugador, 12);
		sincronizar();
		expect(screen.getByText('Winded')).toHaveAttribute('title', expect.stringContaining('-3 accuracy'));

		gastarStamina(jugador, 100);
		sincronizar();
		expect(screen.getByText('Spent')).toBeInTheDocument();
		expect(screen.queryByText('Winded')).toBeNull();
		// No se repite entre los efectos ni en la consola.
		expect(screen.queryByText(/! (winded|spent)/)).toBeNull();
		expect(mensajes()).toEqual([]);
	});

	test.each([[30, 'Load 30 / 30 kg'], [35, 'Load 35 / 30 kg (encumbered)'], [40, 'Load 40 / 30 kg (heavily encumbered)'], [50, 'Load 50 / 30 kg (overloaded)']])('con %d kg | %s', (kg, texto) => {
		cargar(kg);
		renderizar();

		expect(screen.getByText(texto)).toBeInTheDocument();
	});

	test('el title de la carga | dice qué cuesta', () => {
		cargar(35);
		renderizar();

		expect(screen.getByText(/^Load/)).toHaveAttribute(
			'title', 'Max weight 30: 3 × STR 10. You\'re encumbered: -10 speed, and everything that tires you costs 25 % more stamina.'
		);
	});

	test('el inventario | también muestra el encumbrance', () => {
		cargar(35);
		renderizar();

		teclear('i');

		expect(screen.getByText(/^Weight:/)).toHaveTextContent('Weight: 35 / 30 kg (encumbered)');
	});

});

describe('el comando Run (STMI-2)', () => {

	test('el botón | lo prende y lo apaga, sin consumir el turno; con el jugador sigiloso, apaga el sigilo', () => {
		cambiarSigilo(jugador, true);
		renderizar();
		const antes = Tiempo.obtenerTranscurrido();
		expect(botonDeCorrer()).toHaveTextContent('Run: off');

		fireEvent.click(botonDeCorrer());
		sincronizar();

		expect([corre(jugador), andaSigiloso(jugador)]).toEqual([true, false]);
		expect(botonDeCorrer()).toHaveTextContent('Run: on');
		expect(botonDeCorrer()).toHaveAttribute('aria-pressed', 'true');

		fireEvent.click(botonDeCorrer());
		sincronizar();

		expect(corre(jugador)).toBe(false);
		expect(Tiempo.obtenerTranscurrido()).toBe(antes);
		expect(mensajes()).toEqual(['You start running.', 'You stop running.']);
	});

	test('R | hace lo mismo; si no se puede, la consola dice por qué', () => {
		renderizar();
		teclear('R');
		expect(corre(jugador)).toBe(true);
		teclear('R');
		expect(corre(jugador)).toBe(false);

		cargar(50);
		teclear('R');

		expect(corre(jugador)).toBe(false);
		expect(mensajes().slice(-1)).toEqual(['You\'re carrying too much to run.']);
	});

	test('el menú de acciones | Run; corriendo, Stop running; sin poder, deshabilitado con el motivo', () => {
		renderizar();
		teclear(' ');
		const run = screen.getByRole('option', { name: /^Run/ });
		expect(run).toHaveTextContent('(R)');
		act(() => {
			fireEvent.click(run);
		});
		expect(corre(jugador)).toBe(true);

		teclear(' ');
		expect(screen.getByRole('option', { name: /^Stop running/ })).toBeInTheDocument();
		teclear('Escape');
		teclear('R');
		fijarStamina(jugador, 0);
		teclear(' ');

		expect(screen.getByRole('option', { name: /^Run/ })).toHaveAttribute('aria-disabled', 'true');
	});

	test('si deja de correr solo | la consola dice por qué', () => {
		renderizar();
		teclear('R');
		fijarStamina(jugador, 2);

		teclear('l');

		expect(tile(5, 4).actor).toBe(jugador);
		expect(mensajes()).toContain('You stop running. You\'re out of breath.');
	});

});

describe('la pantalla del personaje (STMI-3)', () => {

	test('la velocidad, la stamina, el estorbo y el encumbrance, con su explicación', () => {
		cargar(35);
		ponerEquipo(jugador, EntidadFactory.crearItem('wooden_shield' as IdEntidad));
		const linea = (id: string): { texto: string, detalle: string[] } => vistaDelPersonaje(jugador).find((otra) => otra.id === id);

		expect(linea('velocidad').texto).toBe('Speed 75 ▼');
		expect(linea('velocidad').detalle).toContain('Speed 75: base 100, -25 (heavily encumbered)');
		expect(linea('staminaMaxima').texto).toBe('Max stamina 60');
		expect(linea('estorbo').detalle).toContain('Bulk 1: wooden shield 1');
		expect(linea('encumbrance').texto).toBe('Encumbrance: heavily encumbered');
		expect(linea('encumbrance').detalle[1]).toMatch(/^Load 38 \/ 30 kg \(heavily encumbered\): -25 speed/);
	});

});

describe('los consejos (STMI-4)', () => {

	/** El game loop, al empezar el turno. */
	function consejos(): string[] {
		Consejos.alEmpezarElTurno(jugador);
		return mensajes().filter((texto) => texto.startsWith('Tip:'));
	}

	test('la primera vez que queda agitado', () => {
		fijarStamina(jugador, 5);

		expect(consejos()).toEqual(['Tip: Fighting tires you. Step back and catch your breath before you\'re spent.']);
	});

	test('la primera vez con encumbrance', () => {
		cargar(30);
		expect(consejos()).toEqual([]);

		cargar(35);

		expect(consejos()).toEqual(['Tip: You\'re carrying more than you can handle: you\'re slower and tire faster.']);
	});

});

describe('la velocidad de los demás (VEL-2)', () => {

	test.each([['wolf', 'fast'], ['zombie', 'slow'], ['skeleton', 'slow']] as const)('%s | se describe como %s', (id, texto) => {
		actorEn(id, 6, 4);
		calcularFOV(jugador);

		expect(describirTile(tile(6, 4), jugador.visionComp, jugador)[0]).toContain(texto);
	});

	test('un goblin | nada; con el jugador cargado de más, fast', () => {
		actorEn('goblin', 6, 4);
		calcularFOV(jugador);
		expect(describirTile(tile(6, 4), jugador.visionComp, jugador)[0]).not.toMatch(/fast|slow/);

		cargar(35);

		expect(describirTile(tile(6, 4), jugador.visionComp, jugador)[0]).toContain('fast');
	});

	test.each([
		['wolf', 'Very fast: you can\'t outrun it.'], ['cave_bear', 'Fast: it can catch up with you.'], ['zombie', 'Slow: you can walk away from it.'],
	])('la enciclopedia, %s | %s', (id, texto) => {
		expect(entradaDeLaEnciclopedia('criaturas', id, jugador).lineas).toContain(texto);
	});

});
