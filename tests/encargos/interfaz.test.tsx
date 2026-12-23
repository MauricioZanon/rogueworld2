import { fireEvent, render, screen, within } from '@testing-library/react';
import React from 'react';
import { MemoryRouter, Route } from 'react-router-dom';
import Acciones from '../../src/entidades/acciones/Acciones';
import type Actor from '../../src/entidades/Actor';
import { mercanciasDe, monedasDe, precioDeVenta } from '../../src/entidades/comercio';
import { diasQueQuedan, encargosQueOfrece, monedasDelEncargo, plazoDelEncargo } from '../../src/entidades/encargos/encargos';
import { enFrase, nombreDelEncargo } from '../../src/entidades/encargos/textos';
import type Entidad from '../../src/entidades/Entidad';
import EntidadFactory from '../../src/entidades/EntidadFactory';
import { agregarAlInventario } from '../../src/entidades/inventario';
import { cambiarReputacion, reputacionCon } from '../../src/entidades/reputacion';
import { Locacion, locacionDeLaRegion } from '../../src/mapa/locaciones/locaciones';
import Mapa from '../../src/mapa/Mapa';
import { useStore } from '../../src/store/store';
import { EventManager } from '../../src/utils/event-manager/eventManager';
import { Eventos } from '../../src/utils/eventos/Eventos';
import { comenzarNuevaPartida } from '../../src/utils/partida/nuevaPartida';
import RNG from '../../src/utils/RNG/RNG';
import { MS_POR_DIA_DE_JUEGO } from '../../src/utils/tiempo/calendario';
import { Tiempo } from '../../src/utils/tiempo/Tiempo';
import { capturarTeclado, reiniciarTeclado } from '../../src/vistas/componentes/teclado';
import CapaDeVentanas from '../../src/vistas/gamescreen/components/CapaDeVentanas';
import { precioDeLaOperacion } from '../../src/vistas/gamescreen/controllers/controlComercio';
import { celdaDelMapa, conocimientoDelMapa, describirChunk, leyendaDelMapa } from '../../src/vistas/gamescreen/controllers/controlMapa';
import PlayerViewController from '../../src/vistas/gamescreen/controllers/PlayerViewController';
import { vistaDelPersonaje } from '../../src/vistas/gamescreen/utils/describirPersonaje';
import { escucharAldea } from '../../src/vistas/gamescreen/utils/mensajesDeAldea';
import { alLadoDeUnVecino, conEncargo, elJugador, llevarA, unEncargo } from './encargosDePrueba';

/** Los encargos en la interfaz (spec `specs/archivo/59-encargos.md`, punto 5), en la aldea del este. */

let jugador: Actor;
let vecino: Entidad;
let dejarDeEscuchar: () => void;

beforeEach(() => {
	RNG.setSemilla('encargos');
	Eventos.reiniciar();
	comenzarNuevaPartida();
	jugador = elJugador();
	jugador.inventarioComp.items.length = 0;
	vecino = alLadoDeUnVecino();
	useStore.setState({ ventana: null, mensajesConsola: [] });
	reiniciarTeclado();
	dejarDeEscuchar = escucharAldea();
	EventManager.avanzar();
});

afterEach(() => dejarDeEscuchar());

afterAll(() => Tiempo.reiniciar());

function renderizar(): void {
	capturarTeclado((evento) => PlayerViewController.resolverKeyDown(evento, jest.fn()), { alFondo: true });
	render(
		<MemoryRouter initialEntries={ ['/game screen'] }>
			<Route path="/game screen" component={ CapaDeVentanas } />
		</MemoryRouter>
	);
}

function conversar(): void {
	useStore.getState().setVentana({ tipo: 'conversacion', posicion: { ...vecino.posicion } });
	renderizar();
}

function teclear(tecla: string): void {
	fireEvent.keyDown(window, { key: tecla, code: '', shiftKey: tecla.length === 1 && tecla !== tecla.toLowerCase() });
}

function mensajes(): string[] {
	return useStore.getState().mensajesConsola.map((mensaje) => mensaje.getMensaje().map((parte) => parte.texto).join(''));
}

function opciones(lista: string): HTMLElement[] {
	return within(screen.getByRole('listbox', { name: lista })).getAllByRole('option');
}

/** Un campamento de bandidos cerca de la aldea. */
function campamento(): Locacion {
	for (let rx = -8; rx <= 8; rx++) {
		for (let ry = -8; ry <= 8; ry++) {
			const locacion = locacionDeLaRegion({ rx, ry });
			if (locacion?.tipo.id === 'bandit_camp') return locacion;
		}
	}
	throw new Error('no hay un campamento de bandidos');
}

describe('Any work? (ENI-1)', () => {

	test('Any work? con un vecino | muestra los 3 encargos de la semana con su recompensa y su plazo', () => {
		const ofrecidos = encargosQueOfrece(jugador, vecino);
		conversar();

		teclear('w');

		expect(ofrecidos).toHaveLength(3);
		expect(opciones('Work').map(({ textContent }) => textContent)).toEqual(ofrecidos.map((encargo, i) => (
			`${ 'abc'[i] }) ${ nombreDelEncargo(jugador, encargo) } — ${ monedasDelEncargo(encargo) } c, ${ plazoDelEncargo(encargo) } days`
		)));
	});

	test('elegir uno y Accept | lo toma, lo dice la consola y deja de ofrecerse', () => {
		const [primero] = encargosQueOfrece(jugador, vecino);
		conversar();
		teclear('w');

		teclear('a');
		teclear('y');

		expect(jugador.encargos.map(({ id }) => id)).toEqual([primero.id]);
		expect(mensajes()).toContain(`You take the job: ${ enFrase(nombreDelEncargo(jugador, primero)) }.`);
		expect(opciones('Work')).toHaveLength(2);
	});

	test('el aldeano da un paso mientras se toma uno | la ventana sigue con él, donde esté', () => {
		conversar();
		teclear('w');
		const { posicion } = vecino;
		const avanzar = jest.spyOn(EventManager, 'avanzar').mockImplementation(() => {
			llevarA(vecino, Mapa.buscarTileLibreCercano(jugador.posicion, 1));
		});

		teclear('a');
		teclear('y');
		avanzar.mockRestore();

		expect(vecino.posicion).not.toEqual(posicion);
		expect(useStore.getState().ventana).toEqual({ tipo: 'trabajo', posicion: { ...vecino.posicion } });
	});

	test('con el máximo de encargos | Accept está deshabilitada con el motivo', () => {
		['uno', 'dos', 'tres'].forEach((id) => conEncargo(jugador, unEncargo('traer', { id, objetivo: { item: 'hide', cantidad: 10 } } as never)));
		conversar();
		teclear('w');

		teclear('a');

		expect(opciones('Actions')[0]).toHaveAttribute('aria-disabled', 'true');
		expect(opciones('Actions')[0]).toHaveTextContent('You can\'t take on more work.');
	});

	test('Escape en la lista de encargos | vuelve a la conversación', () => {
		conversar();
		teclear('w');

		teclear('Escape');

		expect(useStore.getState().ventana).toMatchObject({ tipo: 'conversacion' });
	});

	test('con las pieles que pidieron | Hand over 10 hides las cobra y la consola lo cuenta', () => {
		conEncargo(jugador, unEncargo('traer', { objetivo: { item: 'hide', cantidad: 10 } } as never));
		agregarAlInventario(jugador, EntidadFactory.crearItem('hide', 10));
		const antes = reputacionCon(jugador, 'villagers');
		conversar();

		fireEvent.click(screen.getByRole('option', { name: /Hand over 10 hides/ }));

		expect(jugador.encargos).toHaveLength(0);
		expect(reputacionCon(jugador, 'villagers')).toBe(antes + 10);
		expect(mensajes()).toEqual(expect.arrayContaining([`You're paid ${ monedasDe(jugador) } coins.`, 'The villagers think better of you.']));
		expect(useStore.getState().ventana).toMatchObject({ tipo: 'conversacion' });
	});

	test('sin las pieles | Hand over 10 hides está deshabilitada y elegirla no hace nada', () => {
		conEncargo(jugador, unEncargo('traer', { objetivo: { item: 'hide', cantidad: 10 } } as never));
		conversar();

		const opcion = screen.getByRole('option', { name: /Hand over 10 hides/ });
		fireEvent.click(opcion);

		expect(opcion).toHaveAttribute('aria-disabled', 'true');
		expect(jugador.encargos).toHaveLength(1);
	});
});

describe('Jobs (ENI-2)', () => {

	test('J con un encargo de traer a medias | muestra el progreso y el plazo', () => {
		conEncargo(jugador, unEncargo('traer', { objetivo: { item: 'hide', cantidad: 10 } } as never), 3);
		agregarAlInventario(jugador, EntidadFactory.crearItem('hide', 6));
		renderizar();

		teclear('J');

		expect(opciones('Jobs')).toHaveLength(1);
		expect(opciones('Jobs')[0]).toHaveTextContent(`Bring 10 hides — Hides: 6/10, ${ diasQueQuedan(jugador.encargos[0]) } days left`);
		expect(diasQueQuedan(jugador.encargos[0])).toBe(3);
	});

	test('J sin encargos, y otra vez J | lo dice y se cierra', () => {
		renderizar();

		teclear('J');
		expect(screen.getByRole('dialog', { name: 'Jobs' })).toHaveTextContent('You have no jobs.');
		teclear('J');

		expect(useStore.getState().ventana).toBeNull();
	});

	test('Show on map | abre el mapa centrado en el objetivo', () => {
		const { region, centro } = campamento();
		conEncargo(jugador, unEncargo('despejar', { objetivo: { region } } as never));
		renderizar();
		teclear('J');
		teclear('a');

		fireEvent.click(screen.getByRole('option', { name: /Show on map/ }));

		expect(useStore.getState().ventana).toEqual({ tipo: 'mapa', centro: { cx: centro.cx, cy: centro.cy } });
		expect(screen.getByRole('dialog')).toHaveTextContent('Job: ');
	});

	test('Abandon | pregunta, y con un sí lo pierde y lo dice la consola', () => {
		conEncargo(jugador, unEncargo('traer', { objetivo: { item: 'hide', cantidad: 10 } } as never));
		renderizar();
		teclear('J');
		teclear('a');
		teclear('x');
		expect(screen.getByRole('alertdialog')).toHaveTextContent('Abandon the job (bring 10 hides)?');
		expect(jugador.encargos).toHaveLength(1);

		teclear('Enter');

		expect(jugador.encargos).toHaveLength(0);
		expect(mensajes()).toContain('You failed the job: bring 10 hides.');
		expect(screen.getByRole('dialog', { name: 'Jobs' })).toHaveTextContent('You have no jobs.');
	});
});

describe('el mapa del mundo (ENI-3)', () => {

	test('el objetivo de un despejar | se marca con * y está en la leyenda', () => {
		const { region, centro } = campamento();
		const chunk = { cx: centro.cx, cy: centro.cy };
		expect(celdaDelMapa(jugador, conocimientoDelMapa(jugador), chunk).simbolo).not.toBe('*');
		conEncargo(jugador, unEncargo('despejar', { objetivo: { region } } as never));

		const conocimiento = conocimientoDelMapa(jugador);
		const celda = celdaDelMapa(jugador, conocimiento, chunk);

		expect(celda.simbolo).toBe('*');
		expect(leyendaDelMapa(conocimiento, [[celda]])).toContainEqual(expect.objectContaining({ simbolo: '*', texto: 'Job target' }));
		expect(describirChunk(jugador, conocimiento, chunk).join('\n')).toMatch(/Job: clear/);
	});

	test('una celda de tundra, que también es un * | en la leyenda es tundra, no un objetivo', () => {
		const { region } = campamento();
		conEncargo(jugador, unEncargo('despejar', { objetivo: { region } } as never));
		const conocimiento = conocimientoDelMapa(jugador);
		const { cx, cy } = conocimiento.jugador;

		const leyenda = leyendaDelMapa(conocimiento, [[{ cx: cx + 1, cy, simbolo: '*', color: '#e8f0f4' }]]);

		expect(leyenda.map(({ texto }) => texto)).not.toContain('Job target');
	});

	test('un encargo de traer | no marca nada', () => {
		conEncargo(jugador, unEncargo('traer', { objetivo: { item: 'hide', cantidad: 10 } } as never));

		expect(conocimientoDelMapa(jugador).encargos.size).toBe(0);
	});
});

describe('la consola y la reputación (ENI-4, ENP-2)', () => {

	test('un encargo cumplido y uno fallado | la consola lo dice', () => {
		conEncargo(jugador, unEncargo('traer', { objetivo: { item: 'hide', cantidad: 10 } } as never), 1);

		Eventos.emitir('encargoHecho', { actor: jugador, encargo: jugador.encargos[0] });
		Eventos.emitir('encargoFallado', { actor: jugador, encargo: jugador.encargos[0], motivo: 'plazo' });

		expect(mensajes()).toContainEqual(expect.stringMatching(/^Job done: .+\. Return to the village\.$/));
		expect(mensajes()).toContain('You failed the job: bring 10 hides.');
	});

	test('la línea de la reputación con los aldeanos | explica los encargos y el descuento', () => {
		const linea = vistaDelPersonaje(jugador).find(({ id }) => id === 'reputacion:villagers');

		expect(linea.detalle.join(' ')).toMatch(/rises when you do jobs/);
		expect(linea.detalle.join(' ')).toMatch(/At 50 or more, their merchants charge you 10% less/);
	});

	test('con 50 de reputación | la ventana del comercio cobra con el descuento, sobre el total', () => {
		cambiarReputacion(jugador, 'villagers', 50 - reputacionCon(jugador, 'villagers'));
		useStore.getState().setVentana({ tipo: 'comercio', posicion: { ...vecino.posicion } } as never);
		const [item] = mercanciasDe(vecino);

		expect(precioDeLaOperacion('mercader', 0, 1)).toBe(precioDeVenta(vecino, item, 1, jugador));
		expect(precioDeLaOperacion('mercader', 0, 1)).toBeLessThanOrEqual(precioDeVenta(vecino, item, 1));
	});
});
