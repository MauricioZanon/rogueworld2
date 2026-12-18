import { act, fireEvent, render, screen } from '@testing-library/react';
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
import { elegirDelMenu } from '../../src/vistas/gamescreen/controllers/menuContextual';
import PlayerViewController from '../../src/vistas/gamescreen/controllers/PlayerViewController';
import { describirTrait } from '../../src/vistas/gamescreen/utils/describirTrait';
import { describirTile } from '../../src/vistas/gamescreen/utils/describirTile';
import { RegistroDeTraits } from '../../src/entidades/traits/RegistroDeTraits';
import { conTodoIluminado } from '../luzDePrueba';

conTodoIluminado();

/** La transitabilidad por actor en la interfaz (spec `specs/archivo/36-transitabilidad-por-actor.md`, punto 5). En `z = 1`. */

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
	jugador = EntidadFactory.crearEntidad('player', { traits });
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
			tile(x, y).terreno = Definiciones.obtener('dirt_floor');
			tile(x, y).actor = null;
		}
	}
	poner(5, 4, 'deep_water');
	jugador = undefined;
	prepararJugador();
	useStore.setState({ mirada: null, accionPendiente: null, ventana: null, mensajesConsola: [] });
	reiniciarTeclado();
});

describe('entrar al agua profunda sin nadar (AGU-5 de specs/archivo/47-variantes-de-locaciones.md)', () => {

	const PREGUNTA = 'You can\'t swim: you\'ll have to hold your breath. Step in anyway?';

	test('el primer paso pregunta; el segundo, ya en el agua, no', () => {
		poner(6, 4, 'deep_water');
		renderizar();
		EventManager.avanzar();

		teclear('Numpad6');
		expect(screen.getByText(PREGUNTA)).toBeInTheDocument();
		teclear('Enter');
		expect(tile(5, 4).actor).toBe(jugador);

		EventManager.avanzar();
		teclear('Numpad6');
		expect(useStore.getState().ventana).toBeNull();
		expect(tile(6, 4).actor).toBe(jugador);
	});

	test('un nadador | entra sin que le pregunte', () => {
		prepararJugador(['swimmer']);
		renderizar();
		EventManager.avanzar();

		teclear('Numpad6');

		expect(useStore.getState().ventana).toBeNull();
		expect(tile(5, 4).actor).toBe(jugador);
	});

	test('caminar hasta la orilla del lago desde el menú | también pregunta, aunque la recuerde sin verla', () => {
		poner(6, 5, 'deep_water');
		calcularFOV(jugador);
		jugador.visionComp.tilesVisibles.delete(tile(6, 5));
		renderizar();
		EventManager.avanzar();

		act(() => elegirDelMenu(tile(6, 5).posicion, 'caminar'));

		expect(screen.getByText(PREGUNTA)).toBeInTheDocument();
	});

	test('un clic más allá de la orilla | no nada hasta ahí: no hay un camino', () => {
		for (let y = 3; y <= 5; y++) {
			poner(5, y, 'deep_water');
			poner(6, y, 'deep_water');
			poner(7, y, 'deep_water');
		}
		calcularFOV(jugador);
		EventManager.avanzar();

		PlayerViewController.resolverClick(tile(6, 4));

		expect(ultimoMensaje()).toBe('You don\'t know a way there.');
	});

});

describe('mirar (TRAU-2)', () => {

	test('el agua profunda | el nombre y los avisos; un nadador solo se moja', () => {
		// Con el hechizo que protege (BMI-1 de `specs/archivo/37-barreras-magicas.md`).
		expect(describirTile(tile(5, 4), jugador.visionComp, jugador)).toEqual([
			'Deep water', 'You can\'t swim: you\'ll have to hold your breath.', 'You\'ll get soaked.', 'The spell water breathing would protect you.',
		]);

		prepararJugador(['swimmer']);
		expect(describirTile(tile(5, 4), jugador.visionComp, jugador)).toEqual(['Deep water', 'You\'ll get soaked.']);
	});

	test('el trait nadador | dice que nada', () => {
		expect(describirTrait(RegistroDeTraits.obtener('swimmer'))).toContain('Can swim across deep water.');
	});

});

describe('la confirmación (TRAU-3)', () => {

	test('un paso a un peligro dañino | pregunta con su aviso; al agua que moja, no', () => {
		const veneno = new Entidad('terreno_de_prueba', Tipo.TERRENO);
		veneno.nombreComp = { nombre: 'toxic bog' };
		veneno.renderComp = { simbolo: '~', colorSimbolo: '#00ff00' };
		veneno.peligro = { efecto: 'poisoned', aviso: 'The fumes are toxic.' };
		tile(3, 4).terreno = veneno;
		poner(4, 5, 'shallow_water');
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
