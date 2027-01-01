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
import VentanaAcciones from '../../src/vistas/gamescreen/components/VentanaAcciones';
import CapaDeVentanas from '../../src/vistas/gamescreen/components/CapaDeVentanas';
import PlayerViewController from '../../src/vistas/gamescreen/controllers/PlayerViewController';
import { TECLAS_POR_DEFECTO, usarTeclas } from '../../src/vistas/gamescreen/controllers/teclas';
import { describirItem } from '../../src/vistas/gamescreen/utils/describirItem';
import { GRUPOS_DEL_PERSONAJE, PESTAÑAS_DEL_PERSONAJE } from '../../src/vistas/gamescreen/utils/describirPersonaje';
import { escucharSkills } from '../../src/vistas/gamescreen/utils/mensajesDeSkills';
import { sincronizarSidebar } from '../../src/vistas/gamescreen/utils/sincronizarSidebar';
import { conTodoIluminado } from '../luzDePrueba';

conTodoIluminado();

/** La pantalla del personaje y los avisos de las skills (spec `specs/archivo/12-skills-y-practica.md`, punto 4). */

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

function elegirPestaña(nombre: string): void {
	fireEvent.click(within(ventanaPersonaje()).getByRole('tab', { name: nombre }));
}

function pestañaElegida(): string {
	return within(ventanaPersonaje()).getByRole('tab', { selected: true }).textContent;
}

function linea(nombre: RegExp): HTMLElement {
	return within(ventanaPersonaje()).getByRole('option', { name: nombre });
}

beforeEach(() => {
	RNG.setSemilla('personaje en la interfaz');
	Mapa.reiniciar();
	for (let x = 0; x <= 4; x++) {
		for (let y = 0; y <= 4; y++) {
			tile(x, y).terreno = EntidadFactory.obtenerDefinicion('dirt_floor');
			tile(x, y).actor = null;
		}
	}
	EventManager.reiniciar();
	Eventos.reiniciar();
	jugador = EntidadFactory.crearEntidad('player');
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

	test('C | abre la ventana con los stats, sin consumir el turno; Escape la cierra', () => {
		renderizar();
		const turno = jugador.aiComp.proximoTurno;

		teclear('C');

		expect(linea(/Strength 10/)).toBeInTheDocument();
		expect(linea(/Accuracy 10/)).toBeInTheDocument();
		expect(linea(/Learning 100/)).toBeInTheDocument();
		['Attributes', 'Combat', 'Stealth', 'Other'].forEach((grupo) => {
			expect(ventanaPersonaje()).toHaveTextContent(grupo);
		});
		expect(within(ventanaPersonaje()).getAllByRole('option')).toHaveLength(6 + 7 + 2 + 18);
		expect(jugador.aiComp.proximoTurno).toBe(turno);

		teclear('Escape');

		expect(useStore.getState().ventana).toBeNull();
	});

	test('una skill con 112 de experiencia | nivel 1 a mitad de camino; resaltada, la práctica y lo que da', () => {
		jugador.skills = { short_blades: 112 };
		renderizar();
		teclear('C');

		elegirPestaña('Skills');
		fireEvent.click(linea(/Short blades 1 · 50 %/));

		expect(ventanaPersonaje()).toHaveTextContent('Practice: 112 of 192 for level 2.');
		expect(ventanaPersonaje()).toHaveTextContent('Per level: +1 to Accuracy, +1 to Critical, when fighting with it.');
		expect(ventanaPersonaje()).toHaveTextContent('At level 1: +1 to Accuracy, +1 to Critical.');
		// Sin un arma corta en la mano, no la usa.
		expect(ventanaPersonaje()).toHaveTextContent('You aren\'t using it now.');
	});

	test('una skill que aplica siempre | no dice que no la usa', () => {
		jugador.skills = { dodge: 192 };
		renderizar();
		teclear('C');

		elegirPestaña('Skills');
		fireEvent.click(linea(/Dodge 2/));

		expect(ventanaPersonaje()).toHaveTextContent('At level 2: +2 to Dodge.');
		expect(ventanaPersonaje()).not.toHaveTextContent('You aren\'t using it now.');
	});

	test('una skill en el máximo | lo dice', () => {
		jugador.skills = { dodge: 50000 };
		renderizar();
		teclear('C');

		elegirPestaña('Skills');
		fireEvent.click(linea(/Dodge 10 · max/));

		expect(ventanaPersonaje()).toHaveTextContent('Max level.');
	});

	test('al resaltar Fuerza | qué hace y de dónde sale', () => {
		renderizar();
		teclear('C');

		fireEvent.click(linea(/Strength 10/));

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

describe('las pestañas (MEN-1, MEN-3 de `specs/mejoras-menores.md`)', () => {

	test('cada grupo está en una sola pestaña', () => {
		expect(PESTAÑAS_DEL_PERSONAJE.flatMap(({ grupos }) => grupos).sort()).toEqual([...GRUPOS_DEL_PERSONAJE].sort());
	});

	test('Tab va a la siguiente y Shift+Tab a la anterior, dando la vuelta', () => {
		renderizar();
		teclear('C');
		expect(pestañaElegida()).toBe('Stats');

		fireEvent.keyDown(window, { key: 'Tab', code: 'Tab' });
		expect(pestañaElegida()).toBe('Skills');

		fireEvent.keyDown(window, { key: 'Tab', code: 'Tab', shiftKey: true });
		fireEvent.keyDown(window, { key: 'Tab', code: 'Tab', shiftKey: true });
		expect(pestañaElegida()).toBe('Spells');
		expect(ventanaPersonaje()).toHaveTextContent('You don\'t know any spells yet.');
	});

});

describe('las skills se descubren (MEN-4 de `specs/mejoras-menores.md`)', () => {

	test('sin practicar nada, o con menos del 1 % | la pestaña no muestra ninguna y lo dice', () => {
		jugador.skills = { dodge: 0.1 };
		renderizar();
		teclear('C');
		elegirPestaña('Skills');

		expect(within(ventanaPersonaje()).queryAllByRole('option')).toHaveLength(0);
		expect(ventanaPersonaje()).toHaveTextContent('You haven\'t discovered any skills yet.');
	});

	test('con el primer 1 % | aparece esa sola, y la consola lo dice una vez', () => {
		Skills.practicar(jugador, 'dodge', 0.1);
		expect(mensajes()).toEqual([]);

		Skills.practicar(jugador, 'dodge', 1);
		Skills.practicar(jugador, 'dodge', 1);

		expect(mensajes()).toEqual(['You discover a new skill: dodge.']);
		renderizar();
		teclear('C');
		elegirPestaña('Skills');
		expect(within(ventanaPersonaje()).getAllByRole('option')).toHaveLength(1);
		expect(linea(/Dodge 0 · 6 %/)).toBeInTheDocument();
	});

	test('una lección de una que no conocía | la descubre y la sube', () => {
		Skills.subirHasta(jugador, 'dodge', 1);

		expect(mensajes()).toEqual(expect.arrayContaining(['You discover a new skill: dodge.', 'Your dodge skill rises to 1.']));
	});

	test('un goblin descubre una | no dice nada', () => {
		Skills.practicar(EntidadFactory.crearEntidad('goblin'), 'dodge', 5);

		expect(mensajes()).toEqual([]);
	});

});

describe('el menú de acciones y la ayuda (SKI-1)', () => {

	test('"Personaje" | abre la ventana, también con la partida terminada', () => {
		const { unmount } = render(<VentanaAcciones />);

		fireEvent.click(screen.getByRole('option', { name: /^Character/ }));
		expect(useStore.getState().ventana).toEqual({ tipo: 'personaje' });
		unmount();

		EventManager.terminarPartida();
		render(<VentanaAcciones />);
		expect(screen.getByRole('option', { name: /^Character/ })).not.toHaveAttribute('aria-disabled');
	});

	test('la ayuda | muestra el comando con su tecla', () => {
		renderizar();

		teclear('?');

		expect(screen.getByRole('dialog', { name: 'Help' })).toHaveTextContent('Character: C');
	});

});

describe('los avisos en la consola (SKI-3)', () => {

	test('el jugador sube desarmado a 1 | lo dice', () => {
		Skills.practicar(jugador, 'unarmed', 32);

		expect(mensajes()).toContain('Your unarmed skill rises to 1.');
	});

	test('un goblin sube una skill | no dice nada', () => {
		const goblin = EntidadFactory.crearEntidad('goblin');

		Skills.practicar(goblin, 'dodge', 100);

		expect(mensajes()).toEqual([]);
	});

});

describe('la skill en la descripción de un item (SKI-4)', () => {

	test('la daga | Skill: short blades.; el escudo | escudos; el pan | nada', () => {
		expect(describirItem(EntidadFactory.crearItem('rusty_dagger'))).toContain('Skill: short blades.');
		expect(describirItem(EntidadFactory.crearItem('wooden_shield'))).toContain('Skill: shields.');
		expect(describirItem(EntidadFactory.crearItem('bread')).join(' ')).not.toMatch(/Skill/);
	});

});
