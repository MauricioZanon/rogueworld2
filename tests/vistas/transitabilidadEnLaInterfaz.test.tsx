import { fireEvent, render, screen } from '@testing-library/react';
import React from 'react';
import { MemoryRouter, Route } from 'react-router-dom';
import Actor from '../../src/entidades/Actor';
import Definiciones from '../../src/entidades/Definiciones';
import Entidad from '../../src/entidades/Entidad';
import EntidadFactory from '../../src/entidades/EntidadFactory';
import { Tipo } from '../../src/entidades/Tipos';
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
import PlayerViewController from '../../src/vistas/gamescreen/controllers/PlayerViewController';
import { describirTrait } from '../../src/vistas/gamescreen/utils/describirTrait';
import { describirTile } from '../../src/vistas/gamescreen/utils/describirTile';
import { RegistroDeTraits } from '../../src/entidades/traits/RegistroDeTraits';
import { conTodoIluminado } from '../luzDePrueba';

conTodoIluminado();

/** La transitabilidad por actor en la interfaz (spec `specs/archivo/transitabilidad-por-actor.md`, punto 5). En `z = 1`. */

function tile(x: number, y: number): Tile {
	return Mapa.obtenerTile(obtenerLocal({ x, y, z: 1 }));
}

function poner(x: number, y: number, id: string): Tile {
	const elTile = tile(x, y);
	elTile.terreno = Definiciones.obtener(id);
	return elTile;
}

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
	fireEvent.keyDown(window, { key: numpad ? tecla.slice(-1) : tecla, code: numpad ? tecla : '' });
}

function ultimoMensaje(): string | undefined {
	return useStore.getState().mensajesConsola[0]?.getMensaje().map((parte) => parte.texto).join('');
}

let jugador: Actor;

function prepararJugador(traits: string[] = []): void {
	if (jugador) Mapa.obtenerTile(jugador.posicion).actor = null;
	EventManager.reiniciar();
	jugador = EntidadFactory.crearEntidad('jugador', { traits });
	tile(4, 4).actor = jugador;
	useStore.getState().usarComoPlayer(jugador);
	calcularFOV(jugador);
}

beforeEach(() => {
	RNG.setSemilla('transitabilidad en la interfaz');
	Mapa.reiniciar();
	Eventos.reiniciar();
	for (let x = 0; x <= 8; x++) {
		for (let y = 0; y <= 8; y++) {
			tile(x, y).terreno = Definiciones.obtener('piso_tierra');
			tile(x, y).actor = null;
		}
	}
	poner(5, 4, 'agua_profunda');
	jugador = undefined;
	prepararJugador();
	useStore.setState({ mirada: null, accionPendiente: null, ventana: null, mensajesConsola: [] });
	reiniciarTeclado();
});

describe('por qué no pasa (TRAU-1)', () => {

	test('moverse contra el agua profunda sin nadar | la consola dice You can\'t swim.', () => {
		renderizar();
		EventManager.avanzar();

		teclear('Numpad6');

		expect(tile(4, 4).actor).toBe(jugador);
		expect(ultimoMensaje()).toBe('You can\'t swim.');
	});

	test('un clic en el agua profunda sin nadar, más allá de la orilla | también lo dice', () => {
		poner(6, 4, 'agua_profunda');
		calcularFOV(jugador);
		EventManager.avanzar();

		PlayerViewController.resolverClick(tile(6, 4));

		expect(ultimoMensaje()).toBe('You can\'t swim.');
	});

});

describe('mirar (TRAU-2)', () => {

	test('el agua profunda | el nombre, el motivo y el aviso; un nadador no ve el motivo', () => {
		// Con el hechizo que deja pasar (BMI-1 de `specs/archivo/barreras-magicas.md`).
		expect(describirTile(tile(5, 4), jugador.visionComp, jugador)).toEqual([
			'Deep water', 'You can\'t swim.', 'The spell water breathing would get you through.', 'You\'ll get soaked.',
		]);

		prepararJugador(['nadador']);
		expect(describirTile(tile(5, 4), jugador.visionComp, jugador)).toEqual(['Deep water', 'You\'ll get soaked.']);
	});

	test('el trait nadador | dice que nada', () => {
		expect(describirTrait(RegistroDeTraits.obtener('nadador'))).toContain('Can swim across deep water.');
	});

});

describe('la confirmación (TRAU-3)', () => {

	test('un paso a un peligro dañino | pregunta con su aviso; al agua que moja, no', () => {
		const veneno = new Entidad('terreno_de_prueba', Tipo.TERRENO);
		veneno.nombreComp = { nombre: 'toxic bog' };
		veneno.renderComp = { simbolo: '~', colorSimbolo: '#00ff00' };
		veneno.peligro = { efecto: 'veneno', aviso: 'The fumes are toxic.' };
		tile(3, 4).terreno = veneno;
		poner(4, 5, 'agua_poco_profunda');
		calcularFOV(jugador);
		renderizar();
		EventManager.avanzar();

		teclear('Numpad4');
		expect(screen.getByText('The fumes are toxic. Step in anyway?')).toBeInTheDocument();
		teclear('Escape');
		expect(tile(4, 4).actor).toBe(jugador);

		teclear('Numpad2');
		expect(useStore.getState().ventana).toBeNull();
		expect(tile(4, 5).actor).toBe(jugador);
	});

});
