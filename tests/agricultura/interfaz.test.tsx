import { act, fireEvent, render, screen, within } from '@testing-library/react';
import React from 'react';
import { MemoryRouter, Route } from 'react-router-dom';
import { accionesPosibles } from '../../src/entidades/acciones/accionesPosibles';
import Actor from '../../src/entidades/Actor';
import Definiciones from '../../src/entidades/Definiciones';
import { Efectos } from '../../src/entidades/efectos/Efectos';
import EntidadFactory from '../../src/entidades/EntidadFactory';
import { agregarAlInventario } from '../../src/entidades/inventario';
import Item from '../../src/entidades/Item';
import { usarMediaDePrueba } from '../../src/mapa/invierno';
import Mapa from '../../src/mapa/Mapa';
import Tile from '../../src/mapa/Tile';
import { useStore } from '../../src/store/store';
import { IdEntidad } from '../../src/types/types';
import { EventManager } from '../../src/utils/event-manager/eventManager';
import { Eventos } from '../../src/utils/eventos/Eventos';
import { calcularFOV } from '../../src/utils/FOV/FOV';
import { Opciones } from '../../src/utils/opciones/Opciones';
import RNG from '../../src/utils/RNG/RNG';
import { fechaDelJuego } from '../../src/utils/tiempo/calendario';
import { Tiempo } from '../../src/utils/tiempo/Tiempo';
import { reiniciarTeclado } from '../../src/vistas/componentes/teclado';
import CapaDeVentanas from '../../src/vistas/gamescreen/components/CapaDeVentanas';
import { PREGUNTA_AGUA_SUCIA, beberAgua } from '../../src/vistas/gamescreen/controllers/accionesDelJugador';
import { recetasParaLaPantalla } from '../../src/vistas/gamescreen/controllers/controlCrafteo';
import { abrirInventario } from '../../src/vistas/gamescreen/controllers/controlInventario';
import { Consejos, escucharConsejos } from '../../src/vistas/gamescreen/utils/consejos';
import { describirItem } from '../../src/vistas/gamescreen/utils/describirItem';
import { describirParaElJugador } from '../../src/vistas/gamescreen/utils/describirTile';
import { entradaDeLaEnciclopedia } from '../../src/vistas/gamescreen/utils/entradaDeLaEnciclopedia';
import { escucharItems } from '../../src/vistas/gamescreen/utils/mensajesDeItems';
import { actorEn, excavarArea, tile as tileEn } from '../entidades/AI-states/mapaDePrueba';
import { conTodoIluminado } from '../luzDePrueba';

/** La interfaz de la agricultura y la conservación (spec `specs/archivo/55-agricultura-y-conservacion.md`, punto 6). En la superficie, a 20 °C. */

const HORA = 3_600_000;
const DIA = 24 * HORA;

let jugador: Actor;
let dejarDeEscuchar: (() => void)[];

conTodoIluminado();

const tile = (x: number, y: number): Tile => tileEn(x, y, 0);

function poner(x: number, y: number, terreno: string, feature: string | null = null): Tile {
	const elTile = tile(x, y);
	elTile.terreno = Definiciones.obtener(terreno);
	elTile.feature = feature ? Definiciones.obtener(feature) : null;
	return elTile;
}

function darle(id: string, cantidad = 1): Item {
	return agregarAlInventario(jugador, EntidadFactory.crearItem(id as IdEntidad, cantidad));
}

function cuantos(id: string): number {
	return jugador.inventarioComp.items.filter((item) => item.id === id).reduce((total, { cantidad }) => total + cantidad, 0);
}

function mensajes(): string[] {
	return useStore.getState().mensajesConsola.map((mensaje) => mensaje.getMensaje().map((parte) => parte.texto).join(''));
}

function renderizar(): void {
	render(
		<MemoryRouter initialEntries={ ['/game screen'] }>
			<Route path="/game screen" component={ CapaDeVentanas } />
		</MemoryRouter>
	);
}

function mirar(lugar: Tile): string[] {
	calcularFOV(jugador);
	return describirParaElJugador(lugar.posicion, jugador);
}

function enciclopedia(id: string): string[] {
	return entradaDeLaEnciclopedia('terrenos', id, jugador).lineas;
}

beforeEach(() => {
	RNG.setSemilla('interfaz de la agricultura');
	localStorage.clear();
	Opciones.cargar();
	Mapa.reiniciar();
	Tiempo.reiniciar();
	EventManager.reiniciar();
	Eventos.reiniciar();
	usarMediaDePrueba(20);
	excavarArea(0, 0, 6, 6, 0);
	jugador = actorEn('player', 2, 2, 0);
	jugador.inventarioComp.items = [];
	useStore.getState().usarComoPlayer(jugador);
	useStore.setState({ mirada: null, accionPendiente: null, ventana: null, mensajesConsola: [], partidaTerminada: false });
	calcularFOV(jugador);
	reiniciarTeclado();
	Consejos.reiniciar();
	dejarDeEscuchar = [escucharItems(), escucharConsejos()];
	EventManager.avanzar();
});

afterEach(() => {
	dejarDeEscuchar.forEach((dejar) => dejar());
	usarMediaDePrueba(null);
	jest.restoreAllMocks();
});

describe('la frescura (AGRU-1)', () => {

	test('un trozo de carne | cuánto le falta al ritmo de ahora, y dónde dura más', () => {
		const carne = darle('chunk_of_raw_meat');
		expect(describirItem(carne)).toContain('Fresh for about 24 h here. Keeps longer somewhere cold.');

		usarMediaDePrueba(10);
		expect(describirItem(carne)).toContain('Fresh for about 2 days here. Keeps longer somewhere cold.');
	});

	test('congelada | lo dice el nombre y la descripción', () => {
		const carne = darle('chunk_of_raw_meat');
		usarMediaDePrueba(-5);
		Tiempo.avanzar(HORA);

		expect(carne.nombreConCantidad()).toBe('chunk of raw meat (frozen)');
		expect(describirItem(carne)).toContain('Frozen: it won\'t spoil, but it has to thaw before you can use it.');
	});

	test('el agua sin hervir y la de pozo | si enferma y qué frasco deja', () => {
		expect(describirItem(darle('flask_of_unboiled_water'))).toEqual(expect.arrayContaining([
			'It might make you sick: boil it first.', 'Leaves an empty flask.',
		]));
		expect(describirItem(darle('flask_of_water'))).not.toContain('It might make you sick: boil it first.');
	});

	test('una semilla | qué da y cuánto tarda', () => {
		expect(describirItem(darle('wheat_seed'))).toContain('Sow it on tilled soil: wheat, ripe after 30 days of spring and summer.');
	});

});

describe('los cultivos (AGRU-2)', () => {

	/** Al mediodía del quinto día de la primavera, para que el trigo tenga tiempo. */
	function enPrimavera(): void {
		for (let i = 0; i < 400 && !(fechaDelJuego().estacion === 'primavera' && fechaDelJuego().dia === 5); i++) Tiempo.avanzar(DIA);
	}

	test('mirarlos | la etapa y cuándo maduran', () => {
		enPrimavera();
		const surco = poner(3, 2, 'tilled_soil', 'wheat_sprouts');
		expect(mirar(surco)).toEqual(expect.arrayContaining(['Wheat sprouts', 'Wheat, sprouting. Ready in about 30 days.']));

		surco.feature = Definiciones.obtener('tall_wheat');
		expect(mirar(surco)).toContain('Wheat, growing. Ready in about 10 days.');
		surco.feature = Definiciones.obtener('young_turnips');
		expect(mirar(surco)).toContain('Turnips, growing. Ready in about 10 days.');
		expect(mirar(surco)).not.toContain('A frost would kill it.');
	});

	test('si lo que le falta cae en días de helada | lo avisa', () => {
		enPrimavera();
		const ahora = Tiempo.obtenerTranscurrido();
		usarMediaDePrueba((_posicion, momento) => (momento > ahora + (5 * DIA) ? -1 : 20));

		expect(mirar(poner(3, 2, 'tilled_soil', 'tall_wheat'))).toContain('A frost would kill it.');
		// El nabo aguanta hasta −3 °C.
		expect(mirar(poner(3, 2, 'tilled_soil', 'young_turnips'))).not.toContain('A frost would kill it.');
	});

	test('maduro | no dice cuánto falta', () => {
		expect(mirar(poner(3, 2, 'tilled_soil', 'ripe_wheat')).join(' ')).not.toContain('Ready in');
	});

});

describe('el agua (AGRU-3)', () => {

	function pregunta(): HTMLElement | null {
		return screen.queryByText(PREGUNTA_AGUA_SUCIA);
	}

	test('beber del lago | pide confirmación cada vez, también si ya se aceptó', () => {
		jugador.carencias.thirst = 500;
		poner(3, 2, 'shallow_water');
		renderizar();

		act(() => beberAgua());
		expect(pregunta()).toBeInTheDocument();
		expect(jugador.actividad).toBeUndefined();
		fireEvent.click(screen.getByRole('button', { name: /No/ }));
		expect(jugador.actividad).toBeUndefined();

		act(() => beberAgua());
		fireEvent.click(screen.getByRole('button', { name: /Yes/ }));
		expect(jugador.actividad?.id).toBe('beber');

		jugador.actividad = undefined;
		act(() => beberAgua());
		expect(pregunta()).toBeInTheDocument();
		expect(jugador.actividad).toBeUndefined();
	});

	test('del pozo, o sin sed | no pregunta', () => {
		jugador.carencias.thirst = 500;
		poner(3, 2, 'dirt_floor', 'well');
		beberAgua();
		expect(useStore.getState().ventana).toBeNull();
		expect(jugador.actividad?.id).toBe('beber');

		jugador.actividad = undefined;
		jugador.carencias.thirst = 0;
		poner(3, 2, 'shallow_water');
		beberAgua();
		expect(useStore.getState().ventana).toBeNull();
		expect(mensajes()[0]).toMatch(/thirsty/);
	});

	/** Elige el item en el inventario y devuelve la acción de ese nombre. */
	function accionDelInventario(item: RegExp, accion: string): HTMLElement {
		act(() => abrirInventario('ver'));
		fireEvent.click(screen.getAllByRole('option', { name: item })[0]);
		return screen.getByRole('option', { name: (nombre) => nombre.startsWith(accion) });
	}

	test('Fill the flask en el inventario | llena uno con el agua de al lado, y la consola lo dice', () => {
		darle('empty_flask', 2);
		renderizar();
		expect(accionDelInventario(/empty flasks/, 'Fill the flask')).toHaveAttribute('title', 'There\'s no water nearby.');
		act(() => useStore.getState().setVentana(null));

		poner(1, 1, 'shallow_water');
		poner(3, 2, 'dirt_floor', 'well');
		fireEvent.click(accionDelInventario(/empty flasks/, 'Fill the flask'));

		expect([cuantos('empty_flask'), cuantos('flask_of_water'), cuantos('flask_of_unboiled_water')]).toEqual([1, 1, 0]);
		expect(mensajes()).toContain('You fill the flask: flask of water.');
		expect(useStore.getState().ventana).toBeNull();
	});

	test('Sow en el inventario | siembra en la tierra labrada de al lado', () => {
		darle('turnip_seed', 2);
		renderizar();
		expect(accionDelInventario(/turnip seeds/, 'Sow')).toHaveAttribute('title', 'There\'s no free tilled soil next to you.');
		act(() => useStore.getState().setVentana(null));

		const surco = poner(3, 2, 'tilled_soil');
		fireEvent.click(accionDelInventario(/turnip seeds/, 'Sow'));

		expect(surco.feature.id).toBe('turnip_sprouts');
		expect(cuantos('turnip_seed')).toBe(1);
		expect(mensajes()).toContain('You sow: turnip seed.');
	});

	test('el menú contextual de la tierra labrada | una opción por cada semilla que se tiene', () => {
		darle('turnip_seed', 2);
		darle('wheat_seed');

		const textos = accionesPosibles(jugador, poner(3, 2, 'tilled_soil')).filter(({ id }) => id.startsWith('sembrar')).map(({ texto }) => texto);

		expect(textos).toHaveLength(2);
		textos.forEach((texto) => expect(texto).toMatch(/^Sow /));
	});

});

describe('los consejos (AGRU-4)', () => {

	function empiezaElTurno(): void {
		Consejos.alEmpezarElTurno(jugador);
	}

	test('la primera vez que el agua enferma | hervirla', () => {
		Efectos.aplicar(jugador, 'stomach_sick');
		empiezaElTurno();

		expect(mensajes()).toContain('Tip: Boil water in a pot by a fire before drinking it.');
	});

	test('la primera carne por pudrirse | conservarla; la fresca, no', () => {
		const carne = darle('chunk_of_raw_meat');
		empiezaElTurno();
		expect(Opciones.vioElConsejo('conservar_carne')).toBe(false);

		carne.podredumbre = carne.perecedero * 0.8;
		empiezaElTurno();

		expect(mensajes()).toContain('Tip: Smoke, dry or salt meat to keep it for weeks.');
	});

});

describe('la enciclopedia y el crafteo', () => {

	test('el agua | si se bebe y si puede enfermar', () => {
		expect(enciclopedia('well')).toContain('You can drink from it.');
		expect(enciclopedia('shallow_water')).toContain('You can drink from it, but it might make you sick.');
		expect(enciclopedia('salt_water')).toContain('Salt water: you can\'t drink it.');
	});

	test('el pasto y la tierra | que se aran; el cultivo, en qué se convierte; la despensa, cuánto conserva', () => {
		expect(enciclopedia('dirt_floor').join(' ')).toMatch(/You can till it with .* to sow seeds, on the surface\./);
		expect(enciclopedia('grass_floor').join(' ')).toMatch(/Gather .*plant fiber.*You can till it/);
		expect(enciclopedia('wheat_sprouts')).toContain('Grows into young wheat in 10 days of spring and summer. A frost kills it.');
		expect(enciclopedia('pantry')).toContain('Food keeps 2 times longer inside.');
	});

	test('un perecedero | cuánto dura', () => {
		expect(entradaDeLaEnciclopedia('items', 'piece_of_smoked_meat', jugador).lineas).toContain('Perishable: keeps about 30 days, longer somewhere cold.');
	});

	test('el detalle de las recetas | lo que se recupera y lo que conserva', () => {
		const detalle = (id: string): string[] => recetasParaLaPantalla(jugador, { categoria: null, busqueda: '' }).find((receta) => receta.id === id).detalle;

		expect(detalle('porridge')).toContain('You get back: an empty flask.');
		expect(detalle('root_cellar')).toContain('Food keeps 4 times longer inside.');
	});

});
