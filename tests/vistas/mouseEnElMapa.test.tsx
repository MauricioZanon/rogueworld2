import Acciones from '../../src/entidades/acciones/Acciones';
import { act, fireEvent, render, screen, within } from '@testing-library/react';
import React from 'react';
import { MemoryRouter, Route } from 'react-router-dom';
import Entidad from '../../src/entidades/Entidad';
import EntidadFactory from '../../src/entidades/EntidadFactory';
import { Tipo } from '../../src/entidades/Tipos';
import Mapa from '../../src/mapa/Mapa';
import { obtenerLocal } from '../../src/mapa/Posicion';
import Tile from '../../src/mapa/Tile';
import { PuntoEnElMapa, useStore } from '../../src/store/store';
import { EventManager } from '../../src/utils/event-manager/eventManager';
import { calcularFOV } from '../../src/utils/FOV/FOV';
import RNG from '../../src/utils/RNG/RNG';
import { estiloJuntoAlCursor } from '../../src/vistas/componentes/juntoAlCursor';
import { capturarTeclado, reiniciarTeclado } from '../../src/vistas/componentes/teclado';
import CapaDeVentanas from '../../src/vistas/gamescreen/components/CapaDeVentanas';
import TooltipDelMapa from '../../src/vistas/gamescreen/components/TooltipDelMapa';
import PlayerViewController from '../../src/vistas/gamescreen/controllers/PlayerViewController';
import { celdaEn, posicionEnCanvas } from '../../src/vistas/gamescreen/utils/celdas';
import { registrarMovimientoDelPuntero, sincronizarTooltip } from '../../src/vistas/gamescreen/utils/tooltip';
import { Stats } from '../../src/entidades/stats/stats';
import { conTodoIluminado } from '../luzDePrueba';
import { yaLoDescubrio } from '../sigiloDePrueba';

/** Resalta la opción con las flechas (pasar el mouse no resalta, y un clic la elige). */
function resaltarConFlechas(opcion: HTMLElement): void {
	for (let i = 0; i < 50 && opcion.getAttribute('aria-selected') !== 'true'; i++) {
		fireEvent.keyDown(window, { key: 'ArrowDown' });
	}
	expect(opcion).toHaveAttribute('aria-selected', 'true');
}

conTodoIluminado();

/** En `z = 1` todo es pared salvo lo que se excava. */
function tile(x: number, y: number): Tile {
	return Mapa.obtenerTile(obtenerLocal({ x, y, z: 1 }));
}

const PUNTO: PuntoEnElMapa = { x: 100, y: 80, ancho: 800, alto: 600 };

let jugador: Entidad;

function ultimoMensaje(): string | undefined {
	return useStore.getState().mensajesConsola[0]?.getMensaje().map((parte) => parte.texto).join('');
}

/** Un actor de una facción neutral con el jugador, armado a mano: sin `saludos`, no se le habla. */
function aldeano(): Entidad {
	const actor = new Entidad('aldeano_prueba', Tipo.ACTOR);
	actor.nombreComp = { nombre: 'villager' };
	actor.renderComp = { simbolo: 'v', colorSimbolo: '#fff' };
	actor.faccion = 'villagers';
	actor.statsComp = { base: { STR: 5, DEX: 5, INT: 5, CUN: 5, WIS: 5, CON: 2 }, salud: { actual: 10, regeneracion: 0 } };
	return actor;
}

/** Un goblin que no actúa: no está en la cola de turnos. */
function goblinQuieto(): Entidad {
	const goblin = EntidadFactory.crearEntidad('goblin');
	EventManager.quitar(goblin);
	return goblin;
}

/** Como `GameScreenVC`: el controlador del jugador es el dueño del teclado de abajo, y las ventanas se dibujan encima. */
function renderizar(): void {
	capturarTeclado((evento) => PlayerViewController.resolverKeyDown(evento), { alFondo: true });
	render(
		<MemoryRouter initialEntries={ ['/game screen'] }>
			<Route path="/game screen" render={ () => <><CapaDeVentanas /><TooltipDelMapa /></> } />
		</MemoryRouter>
	);
}

beforeEach(() => {
	RNG.setSemilla('mouse');
	Mapa.reiniciar();
	for (let x = 0; x <= 6; x++) {
		for (let y = 0; y <= 6; y++) {
			tile(x, y).terreno = EntidadFactory.obtenerDefinicion('dirt_floor');
			tile(x, y).actor = null;
		}
	}
	EventManager.reiniciar();
	jugador = EntidadFactory.crearEntidad('player');
	tile(1, 1).actor = jugador;
	useStore.getState().usarComoPlayer(jugador);
	useStore.setState({ mirada: null, accionPendiente: null, ventana: null, tooltip: null, mensajesConsola: [] });
	calcularFOV(jugador);
	reiniciarTeclado();
});

describe('la celda bajo el puntero (MOUSE-5)', () => {

	test.each([
		[0, 0, 0, 0],
		[17.99, 17.99, 0, 0],
		[18, 18, 1, 1],
		[35.5, 36, 1, 2],
		[899, 539, 49, 29],
	])('celdaEn(%d, %d, 18) | columna %d, fila %d', (x, y, i, j) => {
		expect(celdaEn(x, y, 18)).toEqual({ i, j });
	});

	test('posicionEnCanvas | pasa de los píxeles en pantalla a los del canvas estirado por CSS', () => {
		// Un canvas de 800×600 que se ve de 1000×300.
		expect(posicionEnCanvas(500, 150, 1000, 300, 800, 600)).toEqual({ x: 400, y: 300 });
	});

});

describe('clic izquierdo: la acción por defecto (MOUSE-1)', () => {

	test('en un goblin adyacente | le quita salud y el jugador no camina', () => {
		const goblin = goblinQuieto();
		tile(2, 1).actor = goblin;
		calcularFOV(jugador);
		const salud = goblin.statsComp.salud.actual;
		const turno = jugador.aiComp.proximoTurno;
		// El ataque puede fallar: con la semilla fija, se repite hasta que pegue (cada intento consume el turno).
		for (let i = 0; i < 20 && goblin.statsComp.salud.actual === salud; i++) {
			EventManager.reiniciar();
			EventManager.agregar(jugador);
			PlayerViewController.resolverClick(tile(2, 1));
		}

		expect(goblin.statsComp.salud.actual).toBeLessThan(salud);
		expect(jugador.posicion).toEqual(tile(1, 1).posicion);
		expect(jugador.aiComp.proximoTurno).toBeGreaterThan(turno);
		expect(jugador.movimientoComp.path ?? []).toEqual([]);
	});

	test('en una puerta cerrada adyacente | la abre', () => {
		tile(1, 0).terreno = EntidadFactory.obtenerDefinicion('closed_door');
		calcularFOV(jugador);

		PlayerViewController.resolverClick(tile(1, 0));

		expect(tile(1, 0).terreno.id).toBe('open_door');
		expect(jugador.posicion).toEqual(tile(1, 1).posicion);
	});

	test('en el tile del jugador con un item | lo recoge', () => {
		const daga = EntidadFactory.crearItem('rusty_dagger');
		tile(1, 1).agregarItem(daga);

		PlayerViewController.resolverClick(tile(1, 1));

		expect(jugador.inventarioComp.items).toContain(daga);
	});

	test('en una pared adyacente | "No puedes pasar." y el turno no se consume', () => {
		tile(0, 0).terreno = EntidadFactory.obtenerDefinicion('stone_wall');
		calcularFOV(jugador);
		const turno = jugador.aiComp.proximoTurno;

		PlayerViewController.resolverClick(tile(0, 0));

		expect(ultimoMensaje()).toBe('You can\'t get through.');
		expect(jugador.aiComp.proximoTurno).toBe(turno);
	});

	test('en un tile lejano conocido | asigna el camino sin consumir el turno', () => {
		const turno = jugador.aiComp.proximoTurno;

		PlayerViewController.resolverClick(tile(5, 4));

		const camino = jugador.movimientoComp.path;
		expect(camino[camino.length - 1]).toBe(tile(5, 4));
		expect(jugador.aiComp.proximoTurno).toBe(turno);
	});

	test('en un tile que nunca vio | no hace nada ni escribe en la consola', () => {
		PlayerViewController.resolverClick(tile(30, 30));

		expect(useStore.getState().mensajesConsola).toEqual([]);
		expect(jugador.movimientoComp.path ?? []).toEqual([]);
	});

	test('fuera del turno del jugador | no hace nada (MOUSE-4)', () => {
		const daga = EntidadFactory.crearItem('rusty_dagger');
		tile(1, 1).agregarItem(daga);
		const goblin = goblinQuieto();
		tile(5, 5).actor = goblin;
		// El goblin va antes en la cola: le toca a él.
		goblin.aiComp.proximoTurno = 0;
		jugador.aiComp.proximoTurno = 1000;
		EventManager.reiniciar();
		EventManager.agregar(goblin);
		EventManager.agregar(jugador);

		PlayerViewController.resolverClick(tile(1, 1));
		PlayerViewController.resolverClick(tile(5, 4));

		expect(EventManager.esTurnoDelJugador()).toBe(false);
		expect(tile(1, 1).items).toEqual([daga]);
		expect(jugador.movimientoComp.path ?? []).toEqual([]);
	});

	test('con la partida terminada | no hace nada (MOUSE-4)', () => {
		const daga = EntidadFactory.crearItem('rusty_dagger');
		tile(1, 1).agregarItem(daga);
		EventManager.terminarPartida();

		PlayerViewController.resolverClick(tile(1, 1));

		expect(tile(1, 1).items).toEqual([daga]);
		expect(useStore.getState().mensajesConsola).toEqual([]);
	});

});

describe('clic derecho: el menú contextual (MOUSE-2)', () => {

	function menu(): HTMLElement {
		return screen.getByRole('dialog');
	}

	function abrirMenu(x: number, y: number): void {
		act(() => PlayerViewController.resolverClickDerecho(tile(x, y), PUNTO));
	}

	test('en un neutral adyacente | "Attack" habilitado, con el aviso de que su facción se vuelve hostil (ALDI-5)', () => {
		tile(2, 1).actor = aldeano();
		calcularFOV(jugador);
		renderizar();

		abrirMenu(2, 1);

		const atacar = within(menu()).getByRole('option', { name: /Attack/ });
		expect(atacar).not.toHaveAttribute('aria-disabled');
		resaltarConFlechas(atacar);
		expect(menu()).toHaveTextContent('The villagers will turn hostile.');
		expect(within(menu()).getByRole('option', { name: /^Look \(/ })).not.toHaveAttribute('aria-disabled');
	});

	test('atacar a un neutral desde el menú | pide confirmación; con No, no pasa nada (ALDI-5)', () => {
		const otro = aldeano();
		tile(2, 1).actor = otro;
		calcularFOV(jugador);
		renderizar();
		const turno = jugador.aiComp.proximoTurno;

		abrirMenu(2, 1);
		fireEvent.click(within(menu()).getByRole('option', { name: /Attack/ }));

		expect(screen.getByText('Attack the villager? The villagers will turn hostile.')).toBeInTheDocument();
		fireEvent.click(screen.getByRole('button', { name: /No/ }));

		expect(useStore.getState().ventana).toBeNull();
		expect(otro.statsComp.salud.actual).toBe(10);
		expect(jugador.reputacion ?? {}).toEqual({});
		expect(jugador.aiComp.proximoTurno).toBe(turno);
	});

	test('atacar a un neutral desde el menú y aceptar | lo ataca y la reputación baja (ALDI-5)', () => {
		tile(2, 1).actor = aldeano();
		calcularFOV(jugador);
		renderizar();

		abrirMenu(2, 1);
		fireEvent.click(within(menu()).getByRole('option', { name: /Attack/ }));
		fireEvent.click(screen.getByRole('button', { name: /Yes/ }));

		expect(jugador.reputacion).toEqual({ villagers: -50 });
	});

	test('el título | es la primera línea de lo que el jugador sabe del tile', () => {
		tile(2, 1).actor = yaLoDescubrio(goblinQuieto());
		calcularFOV(jugador);
		renderizar();

		abrirMenu(2, 1);

		expect(menu()).toHaveAccessibleName('Goblin');
	});

	test('elegir "Mirar" | entra en el modo mirar con el cursor en ese tile y cierra el menú', () => {
		renderizar();
		abrirMenu(4, 3);

		fireEvent.click(within(menu()).getByRole('option', { name: /^Look \(/ }));

		expect(useStore.getState().mirada.posicion).toEqual(tile(4, 3).posicion);
		expect(useStore.getState().ventana).toBeNull();
	});

	test('elegir "Pick up" en el tile del jugador | lo recoge y cierra el menú; muestra la tecla del comando', () => {
		const daga = EntidadFactory.crearItem('rusty_dagger');
		tile(1, 1).agregarItem(daga);
		renderizar();
		abrirMenu(1, 1);

		const recoger = within(menu()).getByRole('option', { name: /Pick up/ });
		expect(recoger).toHaveTextContent('(g)');
		fireEvent.click(recoger);

		expect(jugador.inventarioComp.items).toContain(daga);
		expect(useStore.getState().ventana).toBeNull();
	});

	test('la tecla de un comando | elige la acción del menú', () => {
		renderizar();
		abrirMenu(1, 1);
		const turno = jugador.aiComp.proximoTurno;

		fireEvent.keyDown(window, { key: 's' });

		expect(jugador.aiComp.proximoTurno).toBeGreaterThan(turno);
		expect(useStore.getState().ventana).toBeNull();
	});

	test('con el menú abierto | el teclado no llega al juego, y Escape lo cierra', () => {
		renderizar();
		abrirMenu(4, 3);

		fireEvent.keyDown(window, { key: '6', code: 'Numpad6' });

		expect(jugador.posicion).toEqual(tile(1, 1).posicion);

		fireEvent.keyDown(window, { key: 'Escape' });

		expect(useStore.getState().ventana).toBeNull();
		expect(useStore.getState().mirada).toBeNull();
	});

	test('un clic fuera | lo cierra sin hacer nada', () => {
		renderizar();
		abrirMenu(1, 1);
		const turno = jugador.aiComp.proximoTurno;

		fireEvent.click(screen.getByTestId('fondo-de-ventana'));

		expect(useStore.getState().ventana).toBeNull();
		expect(jugador.aiComp.proximoTurno).toBe(turno);
	});

	test('un clic derecho fuera | lo cierra, sin el menú del navegador', () => {
		renderizar();
		abrirMenu(1, 1);

		const evento = new MouseEvent('contextmenu', { bubbles: true, cancelable: true });
		act(() => {
			screen.getByTestId('fondo-de-ventana').dispatchEvent(evento);
		});

		expect(evento.defaultPrevented).toBe(true);
		expect(useStore.getState().ventana).toBeNull();
	});

	test('con la partida terminada | se abre, con todas las acciones deshabilitadas por "The game is over." (MOUSE-4); buscar en la enciclopedia, no', () => {
		EventManager.terminarPartida();
		renderizar();

		abrirMenu(1, 1);

		const opciones = within(menu()).getAllByRole('option');
		// Buscar en la enciclopedia solo muestra (ENCV-5 de `specs/archivo/25-ayuda-en-el-juego.md`): se puede también con la partida terminada.
		const buscar = opciones.filter((opcion) => opcion.textContent.startsWith('Look up'));
		const acciones = opciones.filter((opcion) => !buscar.includes(opcion));
		expect(acciones.length).toBeGreaterThan(0);
		buscar.forEach((opcion) => expect(opcion).not.toHaveAttribute('aria-disabled'));
		acciones.forEach((opcion) => {
			expect(opcion).toHaveAttribute('aria-disabled', 'true');
			expect(opcion).toHaveTextContent('The game is over.');
		});
	});

	test('estiloJuntoAlCursor | se abre hacia el lado con más lugar', () => {
		expect(estiloJuntoAlCursor({ x: 100, y: 80, ancho: 800, alto: 600 }, 4)).toEqual({ left: 104, top: 84 });
		expect(estiloJuntoAlCursor({ x: 700, y: 500, ancho: 800, alto: 600 }, 4)).toEqual({ right: 104, bottom: 104 });
	});

});

describe('el tooltip al pasar el mouse (MOUSE-3)', () => {

	beforeEach(() => registrarMovimientoDelPuntero());

	test('sobre un goblin herido | dice "Goblin (wounded)"', () => {
		const goblin = yaLoDescubrio(goblinQuieto());
		goblin.statsComp.salud.actual = Stats.valor(goblin, 'saludMaxima') - 1;
		tile(3, 1).actor = goblin;
		calcularFOV(jugador);

		sincronizarTooltip({ tile: tile(3, 1), punto: PUNTO });

		expect(useStore.getState().tooltip.descripcion[0]).toBe('Goblin (wounded)');
	});

	test('sobre un tile desconocido | no hay tooltip', () => {
		sincronizarTooltip({ tile: tile(30, 30), punto: PUNTO });

		expect(useStore.getState().tooltip).toBeNull();
	});

	test('fuera del mapa | no hay tooltip', () => {
		sincronizarTooltip({ tile: tile(2, 2), punto: PUNTO });

		sincronizarTooltip(null);

		expect(useStore.getState().tooltip).toBeNull();
	});

	test('el tile cambia sin mover el mouse | se actualiza', () => {
		const goblin = goblinQuieto();
		tile(3, 1).actor = goblin;
		calcularFOV(jugador);
		sincronizarTooltip({ tile: tile(3, 1), punto: PUNTO });

		tile(3, 1).actor = null;
		sincronizarTooltip({ tile: tile(3, 1), punto: PUNTO });

		expect(useStore.getState().tooltip.descripcion).not.toContain('Goblin');
	});

	test('sin cambios | no cambia el estado del store', () => {
		sincronizarTooltip({ tile: tile(2, 2), punto: PUNTO });
		const antes = useStore.getState().tooltip;

		sincronizarTooltip({ tile: tile(2, 2), punto: { ...PUNTO } });

		expect(useStore.getState().tooltip).toBe(antes);
	});

	test('el componente | muestra la descripción, y se oculta con una ventana abierta', () => {
		const goblin = goblinQuieto();
		tile(3, 1).actor = goblin;
		calcularFOV(jugador);
		renderizar();

		act(() => sincronizarTooltip({ tile: tile(3, 1), punto: PUNTO }));

		expect(screen.getByRole('tooltip')).toHaveTextContent('Goblin');

		act(() => useStore.getState().setVentana({ tipo: 'abandonar' }));

		expect(screen.queryByRole('tooltip')).not.toBeInTheDocument();
	});

});

describe('el tooltip solo si se movió el mouse en este turno (TOOL-1 de `specs/archivo/mejoras-de-interfaz.md`)', () => {

	test('se movió el mouse en este turno | hay tooltip', () => {
		registrarMovimientoDelPuntero();

		sincronizarTooltip({ tile: tile(2, 2), punto: PUNTO });

		expect(useStore.getState().tooltip).not.toBeNull();
	});

	test('pasa un turno sin mover el mouse | no hay tooltip; al moverlo, vuelve', () => {
		registrarMovimientoDelPuntero();
		sincronizarTooltip({ tile: tile(2, 2), punto: PUNTO });

		EventManager.accionDelJugador((j) => Acciones.esperar(j));
		EventManager.avanzar();
		sincronizarTooltip({ tile: tile(2, 2), punto: PUNTO });

		expect(useStore.getState().tooltip).toBeNull();

		registrarMovimientoDelPuntero();
		sincronizarTooltip({ tile: tile(2, 2), punto: PUNTO });

		expect(useStore.getState().tooltip).not.toBeNull();
	});

	test('una acción que no consume el turno | el tooltip sigue', () => {
		registrarMovimientoDelPuntero();

		EventManager.accionDelJugador(() => false);
		sincronizarTooltip({ tile: tile(2, 2), punto: PUNTO });

		expect(useStore.getState().tooltip).not.toBeNull();
	});

});
