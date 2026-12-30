import { act, fireEvent, render, screen } from '@testing-library/react';
import React from 'react';
import { MemoryRouter, Route } from 'react-router-dom';
import Actor from '../../src/entidades/Actor';
import { locacionesCercanas, nombreReal, sePuedeElegirLaVariante } from '../../src/entidades/debug/mundo';
import EntidadFactory from '../../src/entidades/EntidadFactory';
import { Stats } from '../../src/entidades/stats/stats';
import { locacionDeLaRegion } from '../../src/mapa/locaciones/locaciones';
import Mapa from '../../src/mapa/Mapa';
import { obtenerLocal } from '../../src/mapa/Posicion';
import Tile from '../../src/mapa/Tile';
import { useStore } from '../../src/store/store';
import { usarDesarrollo } from '../../src/utils/desarrollo';
import { EventManager } from '../../src/utils/event-manager/eventManager';
import { calcularFOV } from '../../src/utils/FOV/FOV';
import RNG from '../../src/utils/RNG/RNG';
import { filtrarOpciones } from '../../src/vistas/componentes/ListaFiltrable';
import SelectorDeNumero from '../../src/vistas/componentes/SelectorDeNumero';
import { capturarTeclado, reiniciarTeclado } from '../../src/vistas/componentes/teclado';
import CapaDeVentanas from '../../src/vistas/gamescreen/components/CapaDeVentanas';
import PlayerViewController from '../../src/vistas/gamescreen/controllers/PlayerViewController';
import { seccionesDeLaAyuda } from '../../src/vistas/gamescreen/controllers/ayuda';
import { COMANDOS, comandosDelGrupo } from '../../src/vistas/gamescreen/controllers/comandos';
import { TECLAS_POR_DEFECTO, comandoDeTecla, comandoDisponible, usarTeclas } from '../../src/vistas/gamescreen/controllers/teclas';

/** En `z = 1` todo es pared salvo lo que se excava. */
function tile(x: number, y: number): Tile {
	return Mapa.obtenerTile(obtenerLocal({ x, y, z: 1 }));
}

let jugador: Actor;

/** Como `GameScreenVC`: el controlador del jugador abajo y las ventanas encima del mapa. */
function renderizar(): void {
	capturarTeclado((evento) => PlayerViewController.resolverKeyDown(evento), { alFondo: true });
	render(
		<MemoryRouter initialEntries={ ['/game screen'] }>
			<Route path="/game screen">
				<CapaDeVentanas />
			</Route>
		</MemoryRouter>
	);
}

function teclear(tecla: string): void {
	act(() => {
		fireEvent.keyDown(window, { key: tecla, code: '' });
	});
}

function escribir(texto: string): void {
	[...texto].forEach(teclear);
}

function elegir(nombre: RegExp): void {
	act(() => {
		fireEvent.click(screen.getByRole('option', { name: nombre }));
	});
}

function ultimoMensaje(): string {
	const [mensaje] = useStore.getState().mensajesConsola;
	return mensaje ? mensaje.getMensaje().map((parte) => parte.texto).join('') : '';
}

beforeEach(() => {
	RNG.setSemilla('debug');
	Mapa.reiniciar();
	for (let x = 0; x <= 6; x++) {
		for (let y = 0; y <= 6; y++) {
			tile(x, y).terreno = EntidadFactory.obtenerDefinicion('dirt_floor');
			tile(x, y).actor = null;
		}
	}
	EventManager.reiniciar();
	jugador = EntidadFactory.crearEntidad('player') as Actor;
	tile(1, 1).actor = jugador;
	useStore.getState().usarComoPlayer(jugador);
	useStore.setState({ mirada: null, accionPendiente: null, ventana: null, cursorDebug: null, mensajesConsola: [], partidaTerminada: false });
	calcularFOV(jugador);
	reiniciarTeclado();
	usarTeclas(TECLAS_POR_DEFECTO);
	usarDesarrollo(true);
});

afterEach(() => {
	usarDesarrollo(null);
});

describe('el acceso al menú de debug (DBG-1, DBG-2)', () => {

	test('fuera de desarrollo no hay comando debug: ninguna tecla lo abre y la ayuda no lo nombra', () => {
		usarDesarrollo(false);
		renderizar();

		expect(comandoDisponible('debug')).toBe(false);
		expect(comandoDeTecla('F9')).toBeNull();
		expect(comandosDelGrupo('Debug')).toEqual([]);
		expect(JSON.stringify(seccionesDeLaAyuda())).not.toContain(COMANDOS.debug.nombre);

		teclear('F9');

		expect(useStore.getState().ventana).toBeNull();
		expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
	});

	test('en desarrollo, F9 abre la ventana de debug, y la ayuda lo nombra', () => {
		renderizar();

		teclear('F9');

		expect(useStore.getState().ventana).toEqual({ tipo: 'debug' });
		expect(screen.getByRole('dialog', { name: 'Debug' })).toBeInTheDocument();
		expect(JSON.stringify(seccionesDeLaAyuda())).toContain(COMANDOS.debug.nombre);
	});

	test('con la partida terminada, F9 también la abre', () => {
		EventManager.terminarPartida();
		useStore.setState({ partidaTerminada: true });
		renderizar();

		teclear('F9');

		expect(screen.getByRole('dialog', { name: 'Debug' })).toBeInTheDocument();
	});

	test('las teclas por defecto siguen sin repetirse con F9', () => {
		const todas = Object.values(TECLAS_POR_DEFECTO).flat();

		expect(TECLAS_POR_DEFECTO.debug).toEqual(['F9']);
		expect(new Set(todas).size).toBe(todas.length);
	});

});

describe('la ventana de debug (DBG-3, DBG-6)', () => {

	test('tiene las cuatro secciones', () => {
		renderizar();
		teclear('F9');

		['Player', 'Items & knowledge', 'World & time', 'Actors'].forEach((seccion) => {
			expect(screen.getByText(seccion, { selector: '.opcion-grupo' })).toBeInTheDocument();
		});
	});

	test('Full heal cura al jugador y lo dice en la consola', () => {
		jugador.statsComp.salud.actual = 1;
		renderizar();
		teclear('F9');

		elegir(/Full heal/);

		expect(jugador.statsComp.salud.actual).toBe(Stats.valor(jugador, 'saludMaxima'));
		expect(ultimoMensaje()).toBe('[debug] Fully healed.');
	});

	test('los items del claro del inicio | los da y lo dice en la consola', () => {
		renderizar();
		teclear('F9');

		elegir(/Give the old starting items/);

		expect(jugador.inventarioComp.items.map(({ id }) => id)).toEqual(expect.arrayContaining(['axe', 'pickaxe', 'scroll_of_light', 'scroll_of_fire_dart']));
		expect(ultimoMensaje()).toMatch(/^\[debug\] Got the old starting items/);
	});

	test('Escape en un paso vuelve a la lista principal y, en ella, cierra la ventana', () => {
		renderizar();
		teclear('F9');
		elegir(/Set health/);
		expect(screen.getByRole('group', { name: 'Health' })).toBeInTheDocument();

		teclear('Escape');

		expect(screen.queryByRole('group', { name: 'Health' })).not.toBeInTheDocument();
		expect(screen.getByRole('option', { name: /Full heal/ })).toBeInTheDocument();

		teclear('Escape');

		expect(useStore.getState().ventana).toBeNull();
	});

	test('Set health escribiendo el número', () => {
		renderizar();
		teclear('F9');
		elegir(/Set health/);

		teclear('Backspace');
		teclear('Backspace');
		teclear('Backspace');
		escribir('7');
		teclear('Enter');

		expect(jugador.statsComp.salud.actual).toBe(7);
	});

	test('Spawn item filtra la lista, pregunta cuántos y dónde', () => {
		renderizar();
		teclear('F9');
		elegir(/Spawn item/);

		escribir('ARROW');
		const opciones = screen.getAllByRole('option');
		opciones.forEach((opcion) => expect(opcion.textContent?.toLowerCase()).toContain('arrow'));
		act(() => {
			fireEvent.click(opciones[0]);
		});
		teclear('Backspace');
		escribir('5');
		teclear('Enter');
		elegir(/In the inventory/);

		const items = jugador.inventarioComp.items.filter((item) => item.nombreComp.nombre.toLowerCase().includes('arrow'));
		expect(items.reduce((total, item) => total + item.cantidad, 0)).toBe(5);
		expect(ultimoMensaje()).toMatch(/^\[debug\] Spawned .* in your inventory\.$/);
	});

	test('Teleport: el cursor del mapa elige el destino y el juego sigue en pausa mientras está', () => {
		renderizar();
		teclear('F9');
		elegir(/Teleport \(choose a place\)/);

		expect(useStore.getState().ventana).toBeNull();
		expect(useStore.getState().cursorDebug?.posicion).toEqual(jugador.posicion);

		teclear('l');
		teclear('l');
		teclear('j');
		teclear('Enter');

		expect(useStore.getState().cursorDebug).toBeNull();
		expect(tile(3, 2).actor).toBe(jugador);
	});

	test('Go to a location: si no se construyó y tiene variantes, pregunta cuál, y dice la que construyó', () => {
		const { locacion } = locacionesCercanas(jugador).find(({ locacion: otra }) => sePuedeElegirLaVariante(otra));
		const { nombre } = locacion.tipo.variantes[0];
		renderizar();
		teclear('F9');
		elegir(/location/i);

		act(() => {
			fireEvent.click(screen.getAllByRole('option').find(({ textContent }) => textContent.includes(`${ nombreReal(locacion) } (level ${ locacion.nivel },`)));
		});

		expect(screen.getByRole('option', { name: /^As rolled/ })).toBeInTheDocument();
		expect(screen.getByRole('option', { name: /^Normal/ })).toBeInTheDocument();
		elegir(new RegExp(`^${ nombre }`, 'i'));

		expect(ultimoMensaje()).toContain(`Teleported to the ${ nombre }.`);
		expect(nombreReal(locacionDeLaRegion(locacion.region))).toBe(nombre);
		expect(useStore.getState().ventana).toBeNull();
	});

	test('Escape con el cursor vuelve a la ventana sin mover al jugador', () => {
		renderizar();
		teclear('F9');
		elegir(/Teleport \(choose a place\)/);

		teclear('l');
		teclear('Escape');

		expect(useStore.getState().cursorDebug).toBeNull();
		expect(useStore.getState().ventana).toEqual({ tipo: 'debug' });
		expect(tile(1, 1).actor).toBe(jugador);
	});

});

describe('ListaFiltrable (DBG-4)', () => {

	const opciones = [
		{ id: 'a', texto: 'Espada corta' },
		{ id: 'b', texto: 'Hacha' },
		{ id: 'c', texto: 'Una ESPADÁ larga' },
		{ id: 'd', texto: 'x', busqueda: 'espada de madera' },
	];

	test.each(['espada', 'Espadá', 'ESPADA'])('"%s" deja solo las que la contienen, sin mayúsculas ni tildes', (buscado) => {
		expect(filtrarOpciones(opciones, buscado).map((opcion) => opcion.id)).toEqual(['a', 'c', 'd']);
	});

	test('sin buscar nada, todas', () => {
		expect(filtrarOpciones(opciones, '  ')).toBe(opciones);
	});

});

describe('SelectorDeNumero (DBG-5)', () => {

	function renderizarSelector(alConfirmar: (valor: number) => void): void {
		reiniciarTeclado();
		render(<SelectorDeNumero etiqueta="Value" minimo={ -100 } maximo={ 100 } inicial={ 0 } alConfirmar={ alConfirmar } alCancelar={ () => undefined } />);
	}

	function valor(): string {
		return (screen.getByRole('textbox', { name: 'Value' }) as HTMLInputElement).value;
	}

	test('baja hasta el mínimo negativo y no más', () => {
		renderizarSelector(() => undefined);

		for (let i = 0; i < 12; i++) teclear('PageDown');

		expect(valor()).toBe('-100');
	});

	test('PageUp suma 10 y Enter confirma', () => {
		const alConfirmar = jest.fn();
		renderizarSelector(alConfirmar);

		teclear('PageUp');
		teclear('ArrowUp');
		teclear('Enter');

		expect(alConfirmar).toHaveBeenCalledWith(11);
	});

	test('el signo menos cambia el signo de lo escrito', () => {
		const alConfirmar = jest.fn();
		renderizarSelector(alConfirmar);

		teclear('Backspace');
		escribir('25');
		teclear('-');
		teclear('Enter');

		expect(alConfirmar).toHaveBeenCalledWith(-25);
	});

});
