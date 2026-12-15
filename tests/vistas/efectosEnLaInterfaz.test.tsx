import React from 'react';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import Actor from '../../src/entidades/Actor';
import { Efectos } from '../../src/entidades/efectos/Efectos';
import EntidadFactory from '../../src/entidades/EntidadFactory';
import Mapa from '../../src/mapa/Mapa';
import { obtenerLocal } from '../../src/mapa/Posicion';
import Tile from '../../src/mapa/Tile';
import { useStore } from '../../src/store/store';
import { EventManager } from '../../src/utils/event-manager/eventManager';
import { Eventos } from '../../src/utils/eventos/Eventos';
import { calcularFOV } from '../../src/utils/FOV/FOV';
import RNG from '../../src/utils/RNG/RNG';
import SideBarVC from '../../src/vistas/gamescreen/components/SideBarVC';
import { tiempoRestante } from '../../src/vistas/gamescreen/utils/describirEfecto';
import { escucharCombate } from '../../src/vistas/gamescreen/utils/mensajesDeCombate';
import { escucharEfectos } from '../../src/vistas/gamescreen/utils/mensajesDeEfectos';
import { sincronizarSidebar } from '../../src/vistas/gamescreen/utils/sincronizarSidebar';
import { conTodoIluminado } from '../luzDePrueba';

conTodoIluminado();

const SEGUNDO = 1000;
const MINUTO = 60 * SEGUNDO;

/** En `z = 1` todo es pared salvo lo que se excava. */
function tile(x: number, y: number): Tile {
	return Mapa.obtenerTile(obtenerLocal({ x, y, z: 1 }));
}

function textosDeLaConsola(): string[] {
	return useStore.getState().mensajesConsola.map((mensaje) => mensaje.getMensaje().map((parte) => parte.texto).join(''));
}

let jugador: Actor;
const desuscribir: (() => void)[] = [];

beforeEach(() => {
	RNG.setSemilla('efectos-interfaz');
	Mapa.reiniciar();
	EventManager.reiniciar();
	Eventos.reiniciar();
	useStore.setState({ mensajesConsola: [], efectosJugador: [] });
	for (let x = 0; x <= 8; x++) {
		for (let y = 0; y <= 8; y++) {
			tile(x, y).terreno = EntidadFactory.obtenerDefinicion('dirt_floor');
			tile(x, y).actor = null;
		}
	}
	jugador = EntidadFactory.crearEntidad('player');
	tile(1, 1).actor = jugador;
	useStore.getState().usarComoPlayer(jugador);
	calcularFOV(jugador);
	desuscribir.push(escucharEfectos(), escucharCombate());
});

afterEach(() => {
	desuscribir.splice(0).forEach((dejar) => dejar());
});

describe('tiempoRestante (EFI-1)', () => {

	test.each([
		[12_300, '13 s'],
		[59 * SEGUNDO, '59 s'],
		[60 * SEGUNDO, '1 min'],
		[61 * SEGUNDO, '2 min'],
		[5 * MINUTO, '5 min'],
		[60 * MINUTO, '1 h'],
		[120 * MINUTO, '2 h'],
	])('%i ms | %s', (ms, texto) => {
		expect(tiempoRestante(ms)).toBe(texto);
	});

	test('un permanente | sin tiempo', () => {
		expect(tiempoRestante(undefined)).toBeNull();
	});

});

describe('los efectos en el sidebar (EFI-1 a EFI-3)', () => {

	test('envenenado y con giant strength | quedan en el store en orden, con su tiempo', () => {
		Efectos.aplicar(jugador, 'poisoned');
		Efectos.aplicar(jugador, 'giant_strength');

		sincronizarSidebar();

		expect(useStore.getState().efectosJugador).toEqual([
			{ id: 'poisoned', nombre: 'poisoned', descripcion: `${ Efectos.obtener('poisoned').descripcion } Treat it with an antidote.`, perjudicial: true, restante: `${ Efectos.obtener('poisoned').duracion } s` },
			{ id: 'giant_strength', nombre: 'giant strength', descripcion: Efectos.obtener('giant_strength').descripcion, perjudicial: false, restante: '1 min' },
		]);
	});

	test('dos llamadas sin cambios | no vuelven a escribir los efectos', () => {
		Efectos.aplicar(jugador, 'poisoned');
		sincronizarSidebar();
		const antes = useStore.getState().efectosJugador;

		sincronizarSidebar();

		expect(useStore.getState().efectosJugador).toBe(antes);
	});

	test('el sidebar | muestra el perjudicial con su marca y la descripción en el title', () => {
		Efectos.aplicar(jugador, 'poisoned');
		Efectos.aplicar(jugador, 'giant_strength');
		sincronizarSidebar();

		render(<MemoryRouter><SideBarVC /></MemoryRouter>);

		const veneno = screen.getByText(`! poisoned ${ Efectos.obtener('poisoned').duracion } s`);
		expect(veneno.getAttribute('title')).toBe(`${ Efectos.obtener('poisoned').descripcion } Treat it with an antidote.`);
		expect(veneno.className).toContain('efecto-perjudicial');
		expect(screen.getByText('giant strength 1 min').getAttribute('title')).toBe(Efectos.obtener('giant_strength').descripcion);
	});

	test('sin efectos | el sidebar no muestra la sección', () => {
		sincronizarSidebar();

		const { container } = render(<MemoryRouter><SideBarVC /></MemoryRouter>);

		expect(container.querySelector('.efectos-jugador')).toBeNull();
	});

});

describe('mensajes de los efectos (EFI-4)', () => {

	test('un efecto en el jugador | avisa al empezar y al terminar', () => {
		Efectos.aplicar(jugador, 'giant_strength');
		expect(textosDeLaConsola()).toEqual(['You are affected by: giant strength.']);

		Efectos.quitar(jugador, 'giant_strength');

		expect(textosDeLaConsola()[0]).toBe('You are no longer affected by: giant strength.');
	});

	test('un efecto en un goblin | no avisa nada', () => {
		const goblin = EntidadFactory.crearEntidad('goblin');
		tile(3, 3).actor = goblin;

		Efectos.aplicar(goblin, 'poisoned');
		Efectos.quitar(goblin, 'poisoned');

		expect(textosDeLaConsola()).toEqual([]);
	});

	test('un goblin visible que muere envenenado | lo dice la consola', () => {
		const goblin = EntidadFactory.crearEntidad('goblin');
		tile(3, 3).actor = goblin;
		goblin.statsComp.salud.actual = 1;
		Efectos.aplicar(goblin, 'poisoned');

		Efectos.avanzar(goblin, 60 * SEGUNDO);

		expect(textosDeLaConsola()[0]).toBe(`The ${ goblin.nombreComp.nombre } dies: poisoned.`);
	});

	test('un goblin que no se ve muere envenenado | nada', () => {
		const goblin = EntidadFactory.crearEntidad('goblin');
		Mapa.obtenerTile(obtenerLocal({ x: 40, y: 40, z: 0 })).actor = goblin;
		goblin.statsComp.salud.actual = 1;
		Efectos.aplicar(goblin, 'poisoned');

		Efectos.avanzar(goblin, 60 * SEGUNDO);

		expect(textosDeLaConsola()).toEqual([]);
	});

	test('el jugador muere envenenado | "You died: poisoned."', () => {
		jugador.statsComp.salud.actual = 1;
		Efectos.aplicar(jugador, 'poisoned');

		Efectos.avanzar(jugador, 60 * SEGUNDO);

		expect(textosDeLaConsola()).toContain('You died: poisoned.');
	});

});
