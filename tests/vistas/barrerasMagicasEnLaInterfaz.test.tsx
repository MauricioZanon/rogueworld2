import { render, screen, fireEvent } from '@testing-library/react';
import React from 'react';
import { MemoryRouter, Route } from 'react-router-dom';
import { accionesPosibles, ejecutarAccion } from '../../src/entidades/acciones/accionesPosibles';
import Actor from '../../src/entidades/Actor';
import Definiciones from '../../src/entidades/Definiciones';
import EntidadFactory from '../../src/entidades/EntidadFactory';
import { agregarAlInventario } from '../../src/entidades/inventario';
import { pistasDeMagia } from '../../src/entidades/magia/barreras';
import Mapa from '../../src/mapa/Mapa';
import { obtenerLocal } from '../../src/mapa/Posicion';
import Tile from '../../src/mapa/Tile';
import { useStore } from '../../src/store/store';
import { IdEntidad } from '../../src/types/types';
import { EventManager } from '../../src/utils/event-manager/eventManager';
import { Eventos } from '../../src/utils/eventos/Eventos';
import { calcularFOV } from '../../src/utils/FOV/FOV';
import RNG from '../../src/utils/RNG/RNG';
import { capturarTeclado, reiniciarTeclado } from '../../src/vistas/componentes/teclado';
import CapaDeVentanas from '../../src/vistas/gamescreen/components/CapaDeVentanas';
import PlayerViewController from '../../src/vistas/gamescreen/controllers/PlayerViewController';
import { describirTile } from '../../src/vistas/gamescreen/utils/describirTile';
import { conTodoIluminado } from '../luzDePrueba';

conTodoIluminado();

/** Las barreras mágicas en la interfaz (spec `specs/archivo/37-barreras-magicas.md`, punto 6). En `z = 1`. */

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
	fireEvent.keyDown(window, { key: numpad ? tecla.slice(-1) : tecla, code: numpad ? tecla : '', shiftKey: tecla.length === 1 && tecla !== tecla.toLowerCase() });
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
	RNG.setSemilla('barreras magicas en la interfaz');
	Mapa.reiniciar();
	Eventos.reiniciar();
	for (let x = 0; x <= 8; x++) {
		for (let y = 0; y <= 8; y++) {
			tile(x, y).terreno = Definiciones.obtener('dirt_floor');
			tile(x, y).actor = null;
		}
	}
	jugador = undefined;
	prepararJugador();
	useStore.setState({ mirada: null, accionPendiente: null, ventana: null, mensajesConsola: [] });
	reiniciarTeclado();
});

describe('mirar dice qué falta (BMI-1)', () => {

	test('una puerta sellada | el nombre, el motivo y el hechizo que la abre', () => {
		poner(5, 4, 'sealed_door');
		calcularFOV(jugador);

		expect(describirTile(tile(5, 4), jugador.visionComp, jugador)).toEqual([
			'Sealed door', 'A magic seal holds the door shut.', 'The spell break seal could open it.',
		]);
	});

	test('la roca viva | el hechizo que la moldea', () => {
		poner(5, 4, 'living_rock');
		calcularFOV(jugador);

		expect(describirTile(tile(5, 4), jugador.visionComp, jugador)).toContain('The spell shape stone could open it.');
	});

	test('el agua profunda | para quien no nada, el hechizo que protege; para un nadador, nada de eso', () => {
		poner(5, 4, 'deep_water');
		calcularFOV(jugador);
		expect(describirTile(tile(5, 4), jugador.visionComp, jugador)).toEqual([
			'Deep water', 'You can\'t swim: you\'ll have to hold your breath.', 'You\'ll get soaked.', 'The spell water breathing would protect you.',
		]);

		prepararJugador(['swimmer']);
		expect(describirTile(tile(5, 4), jugador.visionComp, jugador)).toEqual(['Deep water', 'You\'ll get soaked.']);
	});

	test('el pasaje inundado | para un nadador, el aviso y el hechizo que protege', () => {
		poner(5, 4, 'flooded_passage');
		prepararJugador(['swimmer']);

		expect(describirTile(tile(5, 4), jugador.visionComp, jugador)).toEqual([
			'Flooded passage', 'There\'s no air down there: you\'ll have to hold your breath.', 'The spell water breathing would protect you.',
		]);
	});

	test('pistasDeMagia | sin barrera ni peligro, ninguna', () => {
		expect(pistasDeMagia(jugador, tile(5, 4))).toEqual([]);
	});

});

describe('lanzar sobre la barrera (BMI-2)', () => {

	test('con el pergamino de romper sello | el menú ofrece lanzarlo y elegirlo rompe el sello', () => {
		const puerta = poner(5, 4, 'sealed_door');
		calcularFOV(jugador);
		expect(accionesPosibles(jugador, puerta).some(({ id }) => id === 'lanzarSobre')).toBe(false);

		agregarAlInventario(jugador, EntidadFactory.crearItem('scroll_of_break_seal' as IdEntidad));
		const accion = accionesPosibles(jugador, puerta).find(({ id }) => id === 'lanzarSobre');
		expect(accion?.texto).toMatch(/^Cast break seal \(\d+%\)$/);
		expect(accion?.motivo).toBeUndefined();

		// La tirada de lanzar sale bien.
		const azar = jest.spyOn(RNG, 'getRandom').mockReturnValue(0);
		expect(ejecutarAccion(jugador, puerta, 'lanzarSobre')).toBe(true);
		azar.mockRestore();
		expect(puerta.terreno.id).toBe('closed_door');
	});

	test('lejos | aparece con el motivo', () => {
		const puerta = poner(7, 4, 'sealed_door');
		agregarAlInventario(jugador, EntidadFactory.crearItem('scroll_of_break_seal' as IdEntidad));
		calcularFOV(jugador);

		expect(accionesPosibles(jugador, puerta).find(({ id }) => id === 'lanzarSobre')?.motivo).toBe('It\'s out of range (1 tile).');
	});

	test('el menú contextual | la muestra, y la puerta sellada cuenta para el comando interactuar', () => {
		poner(5, 4, 'sealed_door');
		agregarAlInventario(jugador, EntidadFactory.crearItem('scroll_of_break_seal' as IdEntidad));
		calcularFOV(jugador);
		renderizar();
		EventManager.avanzar();

		teclear('I');

		expect(screen.getByText(/Cast break seal/)).toBeInTheDocument();
	});

});

describe('confirmar una vez (BMI-3)', () => {

	test('el primer paso al pasaje inundado pregunta; el segundo, no', () => {
		poner(5, 4, 'flooded_passage');
		poner(6, 4, 'flooded_passage');
		prepararJugador(['swimmer']);
		renderizar();
		EventManager.avanzar();

		teclear('Numpad6');
		expect(screen.getByText('There\'s no air down there: you\'ll have to hold your breath. Step in anyway?')).toBeInTheDocument();
		teclear('Enter');
		expect(tile(5, 4).actor).toBe(jugador);

		EventManager.avanzar();
		teclear('Numpad6');
		expect(useStore.getState().ventana).toBeNull();
		expect(tile(6, 4).actor).toBe(jugador);
	});

});
