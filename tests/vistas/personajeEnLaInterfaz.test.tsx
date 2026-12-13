import { act, fireEvent, render, screen, within } from '@testing-library/react';
import React from 'react';
import { MemoryRouter, Route } from 'react-router-dom';
import Actor from '../../src/entidades/Actor';
import EntidadFactory from '../../src/entidades/EntidadFactory';
import { Skills } from '../../src/entidades/skills/Skills';
import Mapa from '../../src/mapa/Mapa';
import { obtenerLocal } from '../../src/mapa/Posicion';
import Tile from '../../src/mapa/Tile';
import { useStore } from '../../src/store/store';
import { EventManager } from '../../src/utils/event-manager/eventManager';
import { Eventos } from '../../src/utils/eventos/Eventos';
import { calcularFOV } from '../../src/utils/FOV/FOV';
import RNG from '../../src/utils/RNG/RNG';
import { capturarTeclado, reiniciarTeclado } from '../../src/vistas/componentes/teclado';
import BarraDeAcciones from '../../src/vistas/gamescreen/components/BarraDeAcciones';
import CapaDeVentanas from '../../src/vistas/gamescreen/components/CapaDeVentanas';
import PlayerViewController from '../../src/vistas/gamescreen/controllers/PlayerViewController';
import { TECLAS_POR_DEFECTO, usarTeclas } from '../../src/vistas/gamescreen/controllers/teclas';
import { describirItem } from '../../src/vistas/gamescreen/utils/describirItem';
import { escucharSkills } from '../../src/vistas/gamescreen/utils/mensajesDeSkills';
import { sincronizarSidebar } from '../../src/vistas/gamescreen/utils/sincronizarSidebar';
import { conTodoIluminado } from '../luzDePrueba';

conTodoIluminado();

/** La pantalla del personaje y los avisos de las skills (spec `specs/archivo/skills-y-practica.md`, punto 4). */

function tile(x: number, y: number): Tile {
	return Mapa.obtenerTile(obtenerLocal({ x, y, z: 1 }));
}

let jugador: Actor;
let dejarDeEscuchar: () => void;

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

function ventanaPersonaje(): HTMLElement {
	return screen.getByRole('dialog', { name: 'Character' });
}

function linea(nombre: RegExp): HTMLElement {
	return within(ventanaPersonaje()).getByRole('option', { name: nombre });
}

beforeEach(() => {
	RNG.setSemilla('personaje en la interfaz');
	Mapa.reiniciar();
	for (let x = 0; x <= 4; x++) {
		for (let y = 0; y <= 4; y++) {
			tile(x, y).terreno = EntidadFactory.obtenerDefinicion('piso_tierra');
			tile(x, y).actor = null;
		}
	}
	EventManager.reiniciar();
	Eventos.reiniciar();
	jugador = EntidadFactory.crearEntidad('jugador');
	tile(1, 1).actor = jugador;
	useStore.getState().usarComoPlayer(jugador);
	useStore.setState({ mirada: null, accionPendiente: null, ventana: null, mensajesConsola: [], partidaTerminada: false });
	calcularFOV(jugador);
	reiniciarTeclado();
	usarTeclas(TECLAS_POR_DEFECTO);
	dejarDeEscuchar = escucharSkills();
});

afterEach(() => dejarDeEscuchar());

describe('la ventana del personaje (SKI-1, SKI-2)', () => {

	test('C | abre la ventana con los stats y las habilidades, sin consumir el turno; Escape la cierra', () => {
		renderizar();
		const turno = jugador.aiComp.proximoTurno;

		teclear('C');

		expect(linea(/Strength 10/)).toBeInTheDocument();
		expect(linea(/Accuracy 10/)).toBeInTheDocument();
		expect(linea(/Learning 100/)).toBeInTheDocument();
		expect(linea(/Short blades 0 · 0 %/)).toBeInTheDocument();
		['Attributes', 'Combat', 'Other', 'Skills'].forEach((grupo) => {
			expect(ventanaPersonaje()).toHaveTextContent(grupo);
		});
		expect(within(ventanaPersonaje()).getAllByRole('option')).toHaveLength(6 + 4 + 14 + 22);
		expect(jugador.aiComp.proximoTurno).toBe(turno);

		teclear('Escape');

		expect(useStore.getState().ventana).toBeNull();
	});

	test('una skill con 40 de experiencia | nivel 1 a mitad de camino; resaltada, la práctica y lo que da', () => {
		jugador.skills = { armas_cortas: 40 };
		renderizar();
		teclear('C');

		fireEvent.mouseEnter(linea(/Short blades 1 · 50 %/));

		expect(ventanaPersonaje()).toHaveTextContent('Practice: 40 of 60 for level 2.');
		expect(ventanaPersonaje()).toHaveTextContent('Per level: +1 to Accuracy, +1 to Critical, when fighting with it.');
		expect(ventanaPersonaje()).toHaveTextContent('At level 1: +1 to Accuracy, +1 to Critical.');
		// Sin un arma corta en la mano, no la usa.
		expect(ventanaPersonaje()).toHaveTextContent('You aren\'t using it now.');
	});

	test('una skill que aplica siempre | no dice que no la usa', () => {
		jugador.skills = { esquiva: 60 };
		renderizar();
		teclear('C');

		fireEvent.mouseEnter(linea(/Dodge 2/));

		expect(ventanaPersonaje()).toHaveTextContent('At level 2: +2 to Dodge.');
		expect(ventanaPersonaje()).not.toHaveTextContent('You aren\'t using it now.');
	});

	test('una skill en el máximo | lo dice', () => {
		jugador.skills = { esquiva: 5000 };
		renderizar();
		teclear('C');

		fireEvent.mouseEnter(linea(/Dodge 10 · max/));

		expect(ventanaPersonaje()).toHaveTextContent('Max level.');
	});

	test('al resaltar Fuerza | qué hace y de dónde sale', () => {
		renderizar();
		teclear('C');

		fireEvent.mouseEnter(linea(/Strength 10/));

		expect(ventanaPersonaje()).toHaveTextContent('Strength 10: base 10');
		expect(ventanaPersonaje()).toHaveTextContent(/damage/);
	});

	test('un atributo modificado | con la marca', () => {
		jugador.modificadores = [{ fuente: 'test', nombre: 'test', stat: 'STR', tipo: 'suma', valor: 2 }];
		renderizar();
		teclear('C');

		expect(linea(/Strength 12 ▲/)).toBeInTheDocument();
	});

	test('el detalle va al lado de la lista, en una ventana de tamaño fijo', () => {
		renderizar();
		teclear('C');

		expect(ventanaPersonaje()).toHaveClass('ventana-personaje');
		expect(ventanaPersonaje().querySelector('.lista-de-opciones.detalle-al-lado')).not.toBeNull();
	});

	test('elegir una línea | no hace nada y la ventana sigue abierta', () => {
		renderizar();
		teclear('C');

		fireEvent.click(linea(/Strength 10/));

		expect(useStore.getState().ventana).toEqual({ tipo: 'personaje' });
	});

});

describe('la barra y la ayuda (SKI-1)', () => {

	test('"Personaje" | abre la ventana, también con la partida terminada', () => {
		render(<BarraDeAcciones />);
		act(() => sincronizarSidebar());

		fireEvent.click(screen.getByRole('button', { name: /^Character/ }));
		expect(useStore.getState().ventana).toEqual({ tipo: 'personaje' });
		act(() => useStore.getState().setVentana(null));

		EventManager.terminarPartida();
		act(() => sincronizarSidebar());
		expect(screen.getByRole('button', { name: /^Character/ })).toBeEnabled();
	});

	test('la ayuda | muestra el comando con su tecla', () => {
		renderizar();

		teclear('?');

		expect(screen.getByRole('dialog', { name: 'Help' })).toHaveTextContent('Character: C');
	});

});

describe('los avisos en la consola (SKI-3)', () => {

	test('el jugador sube desarmado a 1 | lo dice', () => {
		Skills.practicar(jugador, 'desarmado', 20);

		expect(mensajes()).toContain('Your unarmed skill rises to 1.');
	});

	test('un goblin sube una skill | no dice nada', () => {
		const goblin = EntidadFactory.crearEntidad('goblin');

		Skills.practicar(goblin, 'esquiva', 100);

		expect(mensajes()).toEqual([]);
	});

});

describe('la skill en la descripción de un item (SKI-4)', () => {

	test('la daga | Skill: short blades.; el escudo | escudos; el pan | nada', () => {
		expect(describirItem(EntidadFactory.crearItem('daga_oxidada'))).toContain('Skill: short blades.');
		expect(describirItem(EntidadFactory.crearItem('escudo_madera'))).toContain('Skill: shields.');
		expect(describirItem(EntidadFactory.crearItem('pan')).join(' ')).not.toMatch(/Skill/);
	});

});
