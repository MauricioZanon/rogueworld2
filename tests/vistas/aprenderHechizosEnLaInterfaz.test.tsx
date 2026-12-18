import { act, fireEvent, render, screen, within } from '@testing-library/react';
import React from 'react';
import { MemoryRouter, Route } from 'react-router-dom';
import Actor from '../../src/entidades/Actor';
import { Efectos } from '../../src/entidades/efectos/Efectos';
import EntidadFactory from '../../src/entidades/EntidadFactory';
import { agregarAlInventario } from '../../src/entidades/inventario';
import Item from '../../src/entidades/Item';
import { aprenderHechizos } from '../../src/entidades/magia/conocimiento';
import { RegistroDeHechizos } from '../../src/entidades/magia/RegistroDeHechizos';
import { RegistroDeTrasfondos } from '../../src/entidades/trasfondos/RegistroDeTrasfondos';
import { experienciaParaNivel } from '../../src/entidades/skills/niveles';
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
import BarraDeHechizos from '../../src/vistas/gamescreen/components/BarraDeHechizos';
import CapaDeVentanas from '../../src/vistas/gamescreen/components/CapaDeVentanas';
import SideBarVC from '../../src/vistas/gamescreen/components/SideBarVC';
import { aprenderDe, opcionesDeLecciones } from '../../src/vistas/gamescreen/controllers/conversacion';
import { SIN_HECHIZOS } from '../../src/vistas/gamescreen/controllers/lanzar';
import { opcionesDelMenu, tilesParaInteractuar } from '../../src/vistas/gamescreen/controllers/menuContextual';
import PlayerViewController from '../../src/vistas/gamescreen/controllers/PlayerViewController';
import { TECLAS_POR_DEFECTO, usarTeclas } from '../../src/vistas/gamescreen/controllers/teclas';
import { describirHechizo } from '../../src/vistas/gamescreen/utils/describirHechizo';
import { describirItem } from '../../src/vistas/gamescreen/utils/describirItem';
import { vistaDelPersonaje } from '../../src/vistas/gamescreen/utils/describirPersonaje';
import { describirTile } from '../../src/vistas/gamescreen/utils/describirTile';
import { describirTrasfondo } from '../../src/vistas/gamescreen/utils/describirTrasfondo';
import { escucharAprendizaje, mensajeDeHechizosAprendidos } from '../../src/vistas/gamescreen/utils/mensajesDeAprendizaje';
import { escucharMagia } from '../../src/vistas/gamescreen/utils/mensajesDeMagia';
import { sincronizarSidebar } from '../../src/vistas/gamescreen/utils/sincronizarSidebar';
import { conTodoIluminado } from '../luzDePrueba';

conTodoIluminado();

/** La interfaz de los hechizos que se aprenden (spec `specs/archivo/35-aprender-hechizos.md`, punto 6). */

function tile(x: number, y: number): Tile {
	return Mapa.obtenerTile(obtenerLocal({ x, y, z: 1 }));
}

function darle(id: string, cantidad = 1): Item {
	return agregarAlInventario(jugador, EntidadFactory.crearItem(id as IdEntidad, cantidad));
}

function hechizo(id: string): ReturnType<typeof RegistroDeHechizos.obtener> {
	return RegistroDeHechizos.obtener(id);
}

function renderizar(): void {
	capturarTeclado((evento) => PlayerViewController.resolverKeyDown(evento, jest.fn()), { alFondo: true });
	render(
		<MemoryRouter initialEntries={ ['/game screen'] }>
			<Route path="/game screen">
				<CapaDeVentanas />
				<BarraDeHechizos />
				<SideBarVC />
			</Route>
		</MemoryRouter>
	);
	act(() => sincronizarSidebar());
}

function teclear(tecla: string): void {
	act(() => {
		fireEvent.keyDown(window, { key: tecla, code: '', shiftKey: tecla.length === 1 && tecla !== tecla.toLowerCase() });
	});
}

function mensajes(): string[] {
	return useStore.getState().mensajesConsola.map((mensaje) => mensaje.getMensaje().map((parte) => parte.texto).join(''));
}

function botonDelHechizo(nombre: string): HTMLButtonElement {
	return within(screen.getByRole('navigation', { name: 'Spells' })).getByRole('button', { name: new RegExp(nombre) });
}

let jugador: Actor;
let dejarDeEscuchar: (() => void)[];

beforeEach(() => {
	RNG.setSemilla('aprender hechizos en la interfaz');
	Mapa.reiniciar();
	for (let x = 0; x <= 14; x++) {
		for (let y = 0; y <= 6; y++) {
			tile(x, y).terreno = EntidadFactory.obtenerDefinicion('dirt_floor');
			tile(x, y).actor = null;
		}
	}
	EventManager.reiniciar();
	Eventos.reiniciar();
	jugador = EntidadFactory.crearEntidad('player');
	jugador.inventarioComp.items = [];
	tile(1, 1).actor = jugador;
	calcularFOV(jugador);
	useStore.getState().usarComoPlayer(jugador);
	useStore.setState({ mirada: null, apuntado: null, accionPendiente: null, ventana: null, mensajesConsola: [], partidaTerminada: false });
	reiniciarTeclado();
	usarTeclas(TECLAS_POR_DEFECTO);
	dejarDeEscuchar = [escucharMagia(), escucharAprendizaje()];
});

afterEach(() => {
	dejarDeEscuchar.forEach((dejar) => dejar());
	jest.restoreAllMocks();
});

describe('la barra y la ventana de hechizos (APHI-1)', () => {

	test('con luz aprendida y sin pergaminos | la barra muestra Light sin × y 1 lo lanza', () => {
		aprenderHechizos(jugador, ['light']);
		renderizar();

		expect(botonDelHechizo('Light')).toHaveTextContent('Light · 3 mp');
		expect(botonDelHechizo('Light').textContent).not.toContain('×');
		jest.spyOn(RNG, 'getRandom').mockReturnValueOnce(0);

		teclear('1');

		expect(Efectos.tiene(jugador, 'magic_light')).toBe(true);
	});

	test('la ventana | pone los conocidos en Known y los pergaminos en Scrolls', () => {
		aprenderHechizos(jugador, ['light']);
		darle('scroll_of_fire_dart');
		renderizar();

		teclear('p');

		const ventana = screen.getByRole('dialog', { name: 'Cast a spell' });
		expect(within(ventana).getByText('Known')).toBeInTheDocument();
		expect(within(ventana).getByText('Scrolls')).toBeInTheDocument();
		expect(within(ventana).getByText(/^Light/)).toBeInTheDocument();
		expect(within(ventana).getByText(/^Fire dart/)).toBeInTheDocument();
	});

	test('sin hechizos | el aviso dice cómo conseguirlos', () => {
		renderizar();

		teclear('p');

		expect(mensajes()).toContain(SIN_HECHIZOS);
		expect(SIN_HECHIZOS).toBe('You have no spells to cast. Learn them from books, teachers and shrines, or find spell scrolls.');
	});

});

describe('describirHechizo (APHI-2)', () => {

	test('con la escuela en 2 | el daño con la potencia y de dónde sale; el nivel para aprenderlo', () => {
		jugador.skills.elements = experienciaParaNivel(2);

		expect(describirHechizo(jugador, hechizo('fire_dart'))).toContain('Damage 5–11 (+20% from elements 2).');
		expect(describirHechizo(jugador, hechizo('fireball'))).toContain('To learn it: elements 2.');
	});

	test('de memoria | no dice que el pergamino se deshace', () => {
		aprenderHechizos(jugador, ['light']);

		expect(describirHechizo(jugador, hechizo('light')).join(' ')).not.toMatch(/crumbles/);
	});

});

describe('el inventario (APHI-3)', () => {

	test('un pergamino | ofrece Study y lo empieza a estudiar', () => {
		darle('scroll_of_light');
		renderizar();

		teclear('i');
		teclear('Enter');
		fireEvent.click(within(screen.getByRole('listbox', { name: 'Actions' })).getByRole('option', { name: /Study/ }));

		expect(useStore.getState().ventana).toBeNull();
		expect(jugador.actividad).toMatchObject({ id: 'leer', recurso: 'scroll_of_light' });
	});

	test('un grimorio | describirItem marca lo conocido y lo que pide nivel', () => {
		const grimorio = darle('tome_of_the_elements');
		aprenderHechizos(jugador, ['light']);

		expect(describirItem(grimorio, jugador)).toContain(
			'Teaches spells: light (known), kindle, fire dart, frost blast (needs elements 1), inner warmth.'
		);
	});

	test('un pergamino | cuánto tarda estudiarlo, o que ya lo sabe', () => {
		const pergamino = darle('scroll_of_light');

		expect(describirItem(pergamino, jugador)).toContain('Study it to learn the spell for good: it takes 20 min and the scroll crumbles.');

		aprenderHechizos(jugador, ['light']);
		expect(describirItem(pergamino, jugador)).toContain('You know this spell: casting it from memory keeps the scroll.');
	});

});

describe('las lecciones (APHI-4)', () => {

	test('el curandero | lista sus hechizos con el precio; aprender uno lo dice en la consola', () => {
		const curandero = EntidadFactory.crearEntidad('healer');
		EventManager.quitar(curandero);
		tile(2, 1).actor = curandero;
		EventManager.agregar(jugador);
		darle('coin', 100);

		const hechizos = opcionesDeLecciones(curandero.posicion).filter(({ grupo }) => grupo === 'Spells');

		// Respirar bajo el agua, desde las barreras mágicas (BMC-3 de `specs/archivo/37-barreras-magicas.md`).
		expect(hechizos.map(({ texto }) => texto)).toEqual(['Spell: mend wounds (40 c)', 'Spell: cleanse (60 c)', 'Spell: water breathing (50 c)']);
		expect(hechizos[0].motivo).toBeUndefined();

		act(() => aprenderDe(curandero.posicion, 'hechizo:mend_wounds'));

		expect(mensajes()).toContain('The healer teaches you the spell mend wounds.');
	});

});

describe('los santuarios (APHI-5)', () => {

	test('describirTile dice qué enseña; el menú contextual ofrece meditar y el comando interactuar lo cuenta', () => {
		const santuario = tile(2, 1);
		santuario.feature = EntidadFactory.obtenerDefinicion('shrine_of_flame' as IdEntidad);
		calcularFOV(jugador);

		expect(describirTile(santuario, jugador.visionComp, jugador)).toContain('It teaches fireball (needs elements 2).');
		expect(opcionesDelMenu(santuario.posicion).find(({ id }) => id === 'meditar')).toMatchObject({
			texto: expect.stringContaining('Meditate at the shrine of flame'),
		});
		expect(tilesParaInteractuar(jugador)).toContain(santuario);
	});

});

describe('el personaje y el trasfondo (APHI-6)', () => {

	test('la pantalla del personaje | lista los hechizos conocidos', () => {
		aprenderHechizos(jugador, ['light', 'daze']);

		const hechizos = vistaDelPersonaje(jugador).filter(({ grupo }) => grupo === 'Spells');

		expect(hechizos.map(({ texto }) => texto)).toEqual(['Light · 3 mp', 'Daze · 5 mp']);
	});

	test('el aprendiz | Spells: light, kindle.', () => {
		expect(describirTrasfondo(RegistroDeTrasfondos.obtener('apprentice'))).toContain('Spells: light, kindle.');
	});

});

describe('la consola (APHI-7)', () => {

	test('los mensajes de cada forma de aprender', () => {
		const pergamino = EntidadFactory.crearItem('scroll_of_light' as IdEntidad);
		const curandero = EntidadFactory.crearEntidad('healer');

		expect(mensajeDeHechizosAprendidos([hechizo('light')])).toBe('You learn the spell light.');
		expect(mensajeDeHechizosAprendidos([hechizo('light'), hechizo('kindle'), hechizo('fire_dart')]))
			.toBe('You learn the spells light, kindle and fire dart.');
		expect(mensajeDeHechizosAprendidos([hechizo('light')], { libro: pergamino })).toBe('You learn the spell light. The scroll crumbles to dust.');
		expect(mensajeDeHechizosAprendidos([hechizo('mend_wounds')], { maestro: curandero })).toBe('The healer teaches you the spell mend wounds.');
		expect(mensajeDeHechizosAprendidos([hechizo('fireball')], { santuario: 'shrine_of_flame' }))
			.toBe('At the shrine of flame, you come to understand the spell fireball.');
	});

	test('solo los del jugador', () => {
		const otro = EntidadFactory.crearEntidad('player');
		EventManager.quitar(otro);

		aprenderHechizos(otro, ['light']);
		aprenderHechizos(jugador, ['light']);

		expect(mensajes()).toEqual(['You learn the spell light.']);
	});

});
