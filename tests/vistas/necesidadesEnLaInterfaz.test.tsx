import { fireEvent, render, screen, within } from '@testing-library/react';
import React from 'react';
import { MemoryRouter, Route } from 'react-router-dom';
import { Actividades } from '../../src/entidades/actividades/Actividades';
import Actor from '../../src/entidades/Actor';
import EntidadFactory from '../../src/entidades/EntidadFactory';
import { Necesidades } from '../../src/entidades/necesidades/Necesidades';
import Mapa from '../../src/mapa/Mapa';
import { obtenerLocal } from '../../src/mapa/Posicion';
import Tile from '../../src/mapa/Tile';
import { useStore } from '../../src/store/store';
import { EventManager } from '../../src/utils/event-manager/eventManager';
import { Eventos } from '../../src/utils/eventos/Eventos';
import { calcularFOV } from '../../src/utils/FOV/FOV';
import RNG from '../../src/utils/RNG/RNG';
import { capturarTeclado, reiniciarTeclado } from '../../src/vistas/componentes/teclado';
import CapaDeVentanas from '../../src/vistas/gamescreen/components/CapaDeVentanas';
import { motivosDelMenuDeAcciones } from '../../src/vistas/gamescreen/controllers/menuDeAcciones';
import PlayerViewController from '../../src/vistas/gamescreen/controllers/PlayerViewController';
import { TECLAS_POR_DEFECTO, usarTeclas } from '../../src/vistas/gamescreen/controllers/teclas';
import { describirItem } from '../../src/vistas/gamescreen/utils/describirItem';
import { textoDeNecesidad } from '../../src/vistas/gamescreen/utils/describirNecesidades';
import { escucharActividades } from '../../src/vistas/gamescreen/utils/mensajesDeActividades';
import { escucharEfectos } from '../../src/vistas/gamescreen/utils/mensajesDeEfectos';
import { escucharItems } from '../../src/vistas/gamescreen/utils/mensajesDeItems';
import { escucharNecesidades } from '../../src/vistas/gamescreen/utils/mensajesDeNecesidades';
import { sincronizarSidebar } from '../../src/vistas/gamescreen/utils/sincronizarSidebar';

/** Las necesidades en la interfaz (spec `specs/archivo/15-necesidades.md`, punto 5). */

const MINUTO = 60_000;

function tile(x: number, y: number): Tile {
	return Mapa.obtenerTile(obtenerLocal({ x, y, z: 1 }));
}

let jugador: Actor;
let dejarDeEscuchar: (() => void)[];

/** Como `GameScreenVC`: el controlador del jugador es el dueño del teclado de abajo, y las ventanas se dibujan encima. */
function renderizar(): void {
	capturarTeclado((evento) => PlayerViewController.resolverKeyDown(evento, jest.fn()), { alFondo: true });
	render(
		<MemoryRouter initialEntries={ ['/game screen'] }>
			<Route path="/game screen" component={ CapaDeVentanas } />
		</MemoryRouter>
	);
}

function teclear(tecla: string): void {
	fireEvent.keyDown(window, { key: tecla, code: '', shiftKey: tecla !== tecla.toLowerCase() });
}

function mensajes(): string[] {
	return useStore.getState().mensajesConsola.map((mensaje) => mensaje.getMensaje().map((parte) => parte.texto).join(''));
}

function avanzarMientrasHaga(): void {
	for (let i = 0; i < 2000 && Actividades.enCurso(jugador); i++) {
		EventManager.avanzar({ pasosDeActividad: 20 });
	}
}

beforeEach(() => {
	RNG.setSemilla('necesidades en la interfaz');
	Mapa.reiniciar();
	for (let x = 0; x <= 8; x++) {
		for (let y = 0; y <= 4; y++) {
			tile(x, y).terreno = EntidadFactory.obtenerDefinicion('dirt_floor');
			tile(x, y).actor = null;
		}
	}
	tile(2, 1).terreno = EntidadFactory.obtenerDefinicion('shallow_water');
	EventManager.reiniciar();
	Eventos.reiniciar();
	jugador = EntidadFactory.crearEntidad('player');
	tile(1, 1).actor = jugador;
	useStore.getState().usarComoPlayer(jugador);
	useStore.setState({ mirada: null, accionPendiente: null, ventana: null, mensajesConsola: [], partidaTerminada: false });
	calcularFOV(jugador);
	reiniciarTeclado();
	usarTeclas(TECLAS_POR_DEFECTO);
	dejarDeEscuchar = [escucharNecesidades(), escucharEfectos(), escucharItems(), escucharActividades()];
});

afterEach(() => dejarDeEscuchar.forEach((dejar) => dejar()));

describe('el sidebar (NECI-1)', () => {

	test('con hambre | dice Hungry y no repite hungry en los efectos', () => {
		Necesidades.avanzar(jugador, 3 * 60 * MINUTO);

		sincronizarSidebar();

		const { necesidadesJugador, efectosJugador } = useStore.getState();
		const hambre = necesidadesJugador.find(({ id }) => id === 'hunger');
		expect(hambre).toMatchObject({ nombre: 'Hunger', estado: 'Hungry', nivel: 1 });
		expect(textoDeNecesidad(hambre)).toBe('Hunger: Hungry');
		expect(efectosJugador.map(({ id }) => id)).not.toContain('hungry');
	});

	test('sin umbral | el estado normal y cuánto falta para el primero', () => {
		sincronizarSidebar();

		const sed = useStore.getState().necesidadesJugador.find(({ id }) => id === 'thirst');
		expect(sed).toMatchObject({ estado: 'Not thirsty', nivel: 0 });
		expect(sed.titulo).toBe('You will be thirsty in about 2 h.');
	});

	test('en el último umbral | la marca y cuánto falta para morir', () => {
		jugador.carencias.hunger = 3120;
		Necesidades.avanzar(jugador, 0);

		sincronizarSidebar();

		const hambre = useStore.getState().necesidadesJugador.find(({ id }) => id === 'hunger');
		expect(textoDeNecesidad(hambre)).toBe('Hunger: ! Starving');
		expect(hambre.titulo).toMatch(/You will die of starvation in about 20 h\.$/);
	});

});

describe('la consola (NECI-2)', () => {

	test('cruzar el umbral de la sed | su aviso, sin el mensaje genérico del efecto', () => {
		Necesidades.avanzar(jugador, 2 * 60 * MINUTO);

		expect(mensajes()).toEqual(['You are getting thirsty. Drink something soon.']);
	});

	test('beber hasta 0 | You are no longer thirsty.', () => {
		jugador.carencias.thirst = 300;
		Necesidades.avanzar(jugador, 0);
		useStore.setState({ mensajesConsola: [] });

		Necesidades.aliviar(jugador, 'thirst', 300);

		expect(mensajes()).toEqual(['You are no longer thirsty.']);
	});

});

describe('los comandos (NECI-3)', () => {

	test('Z con poco cansancio | dice el motivo; el botón de la barra lo tiene', () => {
		renderizar();

		teclear('Z');

		expect(jugador.actividad).toBeUndefined();
		expect(mensajes()[0]).toBe('You aren\'t tired enough to sleep.');
		expect(motivosDelMenuDeAcciones().dormir).toBe('You aren\'t tired enough to sleep.');
	});

	test('Z cansado | empieza a dormir sin consumir el turno', () => {
		jugador.carencias.fatigue = 900;
		const turno = jugador.aiComp.proximoTurno;
		renderizar();

		teclear('Z');

		expect(jugador.actividad?.id).toBe('dormir');
		expect(jugador.aiComp.proximoTurno).toBe(turno);
	});

	test('q al lado del agua | pregunta, porque puede enfermar, y al aceptar empieza a beber', () => {
		jugador.carencias.thirst = 100;
		renderizar();

		teclear('q');
		// AGRU-3 de `specs/archivo/55-agricultura-y-conservacion.md`.
		expect(jugador.actividad).toBeUndefined();
		fireEvent.click(screen.getByRole('button', { name: /Yes/ }));

		expect(jugador.actividad).toMatchObject({ id: 'beber', origen: tile(2, 1).posicion });
	});

	test('q lejos del agua | There\'s no water nearby.', () => {
		tile(1, 1).actor = null;
		tile(6, 3).actor = jugador;
		renderizar();

		teclear('q');

		expect(jugador.actividad).toBeUndefined();
		expect(mensajes()[0]).toBe('There\'s no water nearby.');
	});

});

describe('comer desde el inventario (NECI-4, NECI-5)', () => {

	test('elegir el pan | empieza a comer sin consumir el turno; al terminar, You eat: bread. sin You finish eating.', () => {
		const pan = jugador.inventarioComp.items[0];
		const turno = jugador.aiComp.proximoTurno;
		renderizar();
		teclear('E');

		fireEvent.click(within(screen.getByRole('listbox', { name: 'Items' })).getByRole('option', { name: /bread/ }));

		expect(useStore.getState().ventana).toBeNull();
		expect(jugador.actividad).toMatchObject({ id: 'comer', item: pan.idInstancia });
		expect(jugador.aiComp.proximoTurno).toBe(turno);
		expect(jugador.inventarioComp.items).toContain(pan);

		avanzarMientrasHaga();

		expect(jugador.inventarioComp.items).not.toContain(pan);
		expect(mensajes()).toContain('You eat: bread.');
		expect(mensajes()).not.toContain('You finish eating.');
	});

	test('la descripción del pan | cuánto alimenta y cuánto tarda', () => {
		const lineas = describirItem(jugador.inventarioComp.items[0]);

		expect(lineas).toContain('Satisfies about 5 h of hunger.');
		expect(lineas).toContain('Takes 1 min to eat.');
	});

});
