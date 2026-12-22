import { act, fireEvent, render, screen, within } from '@testing-library/react';
import React from 'react';
import { MemoryRouter } from 'react-router-dom';
import { Actividades } from '../../src/entidades/actividades/Actividades';
import Actor from '../../src/entidades/Actor';
import EntidadFactory from '../../src/entidades/EntidadFactory';
import Mapa from '../../src/mapa/Mapa';
import { obtenerLocal } from '../../src/mapa/Posicion';
import Tile from '../../src/mapa/Tile';
import { useStore } from '../../src/store/store';
import { EventManager } from '../../src/utils/event-manager/eventManager';
import { Eventos } from '../../src/utils/eventos/Eventos';
import { calcularFOV } from '../../src/utils/FOV/FOV';
import RNG from '../../src/utils/RNG/RNG';
import { Tiempo } from '../../src/utils/tiempo/Tiempo';
import { capturarTeclado, reiniciarTeclado } from '../../src/vistas/componentes/teclado';
import CapaDeVentanas from '../../src/vistas/gamescreen/components/CapaDeVentanas';
import PlayerViewController from '../../src/vistas/gamescreen/controllers/PlayerViewController';
import { TECLAS_POR_DEFECTO, usarTeclas } from '../../src/vistas/gamescreen/controllers/teclas';
import { escucharActividades } from '../../src/vistas/gamescreen/utils/mensajesDeActividades';
import { conTodoIluminado } from '../luzDePrueba';

/** Spec `specs/archivo/52-partidas-largas.md`, punto 5: el comando Wait, su ventana y la consola (PLW-2, PLW-3). */

conTodoIluminado();

const HORA = 3_600_000;

function tile(x: number, y: number): Tile {
	return Mapa.obtenerTile(obtenerLocal({ x, y, z: 1 }));
}

let jugador: Actor;
const desuscribir: (() => void)[] = [];

function renderizar(): void {
	capturarTeclado((evento) => PlayerViewController.resolverKeyDown(evento, jest.fn()), { alFondo: true });
	render(
		<MemoryRouter>
			<CapaDeVentanas />
		</MemoryRouter>
	);
}

function teclear(tecla: string): void {
	act(() => {
		fireEvent.keyDown(window, { key: tecla, code: '', shiftKey: tecla !== tecla.toLowerCase() });
	});
}

function textosDeLaConsola(): string[] {
	return useStore.getState().mensajesConsola.map((mensaje) => mensaje.getMensaje().map((parte) => parte.texto).join(''));
}

beforeEach(() => {
	RNG.setSemilla('esperar-interfaz');
	Mapa.reiniciar();
	EventManager.reiniciar();
	Eventos.reiniciar();
	Tiempo.reiniciar();
	for (let x = 0; x <= 8; x++) {
		for (let y = 0; y <= 4; y++) tile(x, y).terreno = EntidadFactory.obtenerDefinicion('dirt_floor');
	}
	jugador = EntidadFactory.crearEntidad('player');
	tile(1, 1).actor = jugador;
	useStore.getState().usarComoPlayer(jugador);
	useStore.setState({ mirada: null, accionPendiente: null, ventana: null, mensajesConsola: [], partidaTerminada: false });
	calcularFOV(jugador);
	reiniciarTeclado();
	usarTeclas(TECLAS_POR_DEFECTO);
	desuscribir.push(escucharActividades());
});

afterEach(() => {
	desuscribir.splice(0).forEach((dejar) => dejar());
});

afterAll(() => {
	Tiempo.reiniciar();
});

describe('la ventana Wait (PLW-2)', () => {

	test('W | abre la ventana con las opciones, cada una con su letra', () => {
		renderizar();

		teclear('W');

		const ventana = screen.getByRole('dialog', { name: 'Wait' });
		const opciones = within(ventana).getAllByRole('option').map((opcion) => opcion.textContent);
		expect(opciones).toEqual([
			expect.stringContaining('Wait 1 hour'),
			expect.stringContaining('Wait until dawn'),
			expect.stringContaining('Wait until dusk'),
			expect.stringContaining('Wait until something happens'),
			expect.stringContaining('Wait…'),
		]);
	});

	test('la letra b | espera hasta el amanecer, cierra la ventana y lo dice la consola (PLW-3)', () => {
		renderizar();
		teclear('W');

		teclear('b');

		expect(screen.queryByRole('dialog')).toBeNull();
		expect(jugador.actividad).toMatchObject({ id: 'esperar', objetivo: 'amanecer' });
		expect(textosDeLaConsola()).toEqual(['You wait until dawn.']);
	});

	test('Wait… | muestra las horas; elegir 8 espera 8 horas', () => {
		renderizar();
		teclear('W');
		const ventana = screen.getByRole('dialog', { name: 'Wait' });

		fireEvent.click(within(ventana).getByText('Wait…'));
		fireEvent.click(within(screen.getByRole('dialog', { name: 'Wait' })).getByText('8 hours'));

		expect(jugador.actividad).toMatchObject({ id: 'esperar', objetivo: 'horas', duracion: 8 * HORA });
		expect(textosDeLaConsola()).toEqual(['You wait for 8 hours.']);
	});

	test('W otra vez | cierra la ventana sin esperar', () => {
		renderizar();
		teclear('W');

		teclear('W');

		expect(screen.queryByRole('dialog')).toBeNull();
		expect(jugador.actividad).toBeUndefined();
	});

	test('el menú de acciones | tiene Wait con su tecla; con un enemigo a la vista, deshabilitado con el motivo', () => {
		renderizar();
		act(() => useStore.getState().setVentana({ tipo: 'acciones' }));
		const esperar = (): HTMLElement => screen.getByRole('option', { name: /^Wait \(W\)/ });
		expect(esperar()).not.toHaveAttribute('aria-disabled');
		act(() => useStore.getState().setVentana(null));

		const goblin = EntidadFactory.crearEntidad('goblin');
		EventManager.quitar(goblin);
		tile(6, 3).actor = goblin;
		calcularFOV(jugador);
		act(() => useStore.getState().setVentana({ tipo: 'acciones' }));

		expect(esperar()).toHaveAttribute('aria-disabled', 'true');
		expect(esperar()).toHaveAttribute('title', 'There are enemies in sight.');
	});

});

describe('la consola (PLW-3)', () => {

	test('un enemigo a la vista | You stop waiting: you see a goblin.', () => {
		Actividades.empezar(jugador, 'esperar', { objetivo: 'algo' });
		Actividades.continuar(jugador);
		const goblin = EntidadFactory.crearEntidad('goblin');
		EventManager.quitar(goblin);
		tile(6, 3).actor = goblin;
		calcularFOV(jugador);

		Actividades.continuar(jugador);

		expect(textosDeLaConsola()).toEqual([`You stop waiting: you see a ${ goblin.nombreComp.nombre }.`]);
	});

});
