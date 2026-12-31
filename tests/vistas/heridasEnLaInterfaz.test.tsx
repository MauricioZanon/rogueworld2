import { yaLoDescubrio } from '../sigiloDePrueba';
import { fireEvent, render, screen, within } from '@testing-library/react';
import React from 'react';
import { MemoryRouter, Route } from 'react-router-dom';
import Acciones from '../../src/entidades/acciones/Acciones';
import Actor from '../../src/entidades/Actor';
import { Efectos } from '../../src/entidades/efectos/Efectos';
import { comoSeTrata, tratamientosDe } from '../../src/entidades/efectos/tratamientos';
import EntidadFactory from '../../src/entidades/EntidadFactory';
import { agregarAlInventario } from '../../src/entidades/inventario';
import Item from '../../src/entidades/Item';
import { completarRecoleccion } from '../../src/entidades/recoleccion';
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
import { TECLAS_POR_DEFECTO, usarTeclas } from '../../src/vistas/gamescreen/controllers/teclas';
import { describirItem } from '../../src/vistas/gamescreen/utils/describirItem';
import { escucharCombate } from '../../src/vistas/gamescreen/utils/mensajesDeCombate';
import { escucharEfectos } from '../../src/vistas/gamescreen/utils/mensajesDeEfectos';
import { sincronizarSidebar } from '../../src/vistas/gamescreen/utils/sincronizarSidebar';
import { dadosFijos } from '../dadosFijos';
import { conTodoIluminado } from '../luzDePrueba';

conTodoIluminado();

/** Las heridas, las enfermedades y la comida podrida en la interfaz (spec `specs/archivo/19-heridas-y-enfermedades.md`, punto 4). */

const MINUTO = 60_000;

function tile(x: number, y: number): Tile {
	return Mapa.obtenerTile(obtenerLocal({ x, y, z: 1 }));
}

let jugador: Actor;
let dejarDeEscuchar: (() => void)[];

/** Como `GameScreenVC`: el controlador del jugador es el dueño del teclado de abajo, y las ventanas se dibujan encima. */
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

function panPodrido(): Item {
	const pan = jugador.inventarioComp.items.find((item) => item.id === 'bread');
	pan.podredumbre = pan.perecedero;
	return pan;
}

beforeEach(() => {
	RNG.setSemilla('heridas en la interfaz');
	Mapa.reiniciar();
	for (let x = 0; x <= 8; x++) {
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
	dejarDeEscuchar = [escucharEfectos(), escucharCombate()];
});

afterEach(() => dejarDeEscuchar.forEach((dejar) => dejar()));

describe('con qué se trata cada estado (HERI-1, HERI-2)', () => {

	test('los tratamientos | salen de los items que quitan el efecto', () => {
		// La cataplasma de milenrama, que se craftea (spec `specs/archivo/21-recetas-y-crafteo.md`), también.
		expect(tratamientosDe('bleeding')).toEqual(['bandage', 'yarrow poultice']);
		expect(comoSeTrata('bleeding')).toBe('Treat it with a bandage or a yarrow poultice.');
		expect(comoSeTrata('sick')).toBe('Treat it with an antidote.');
		expect(comoSeTrata('burning')).toBeUndefined();
	});

	test('en el sidebar | el title del sangrado dice cómo se trata; el de la herida, en qué se convierte y cuándo', () => {
		Efectos.aplicar(jugador, 'bleeding');
		Efectos.aplicar(jugador, 'wounded');

		sincronizarSidebar();

		const [sangrado, herida] = useStore.getState().efectosJugador;
		expect(sangrado.descripcion).toContain('Treat it with a bandage or a yarrow poultice.');
		expect(herida.descripcion).toContain('Treat it with a sprig of yarrow or a yarrow poultice.');
		expect(herida.descripcion).toContain('It will become infected in 1 h.');
		Efectos.avanzar(jugador, 10 * MINUTO);
		sincronizarSidebar();
		expect(useStore.getState().efectosJugador[0].descripcion).toContain('It will become infected in 50 min.');
	});

});

describe('la consola (HERI-3, HERI-4)', () => {

	test('recibir una herida | el aviso dice cómo se trata', () => {
		Efectos.aplicar(jugador, 'bleeding');

		expect(mensajes()).toContain('You are affected by: bleeding. Treat it with a bandage or a yarrow poultice.');
	});

	test('que la herida se infecte | lo dice con su tratamiento, sin decir que la herida terminó', () => {
		Efectos.aplicar(jugador, 'wounded');

		Efectos.avanzar(jugador, 60 * MINUTO);

		expect(mensajes()).toContain('You are now infected. Treat it with a sprig of yarrow or a yarrow poultice.');
		expect(mensajes()).not.toContain('You are no longer affected by: wounded.');
	});

	test('herir a un goblin que se ve | después del golpe, que sangra', () => {
		const goblin = yaLoDescubrio(EntidadFactory.crearEntidad('goblin'));
		tile(2, 1).actor = goblin;
		calcularFOV(jugador);
		const daga = agregarAlInventario(jugador, EntidadFactory.crearItem('rusty_dagger'));
		Acciones.equipar(jugador, daga);

		Acciones.atacar(jugador, tile(2, 1), dadosFijos({ tirada: 2, herida: 0 }));

		expect(mensajes()[0]).toMatch(/^You hit the goblin in the [a-z ]+: \d+ damage\. The goblin is bleeding and wounded\.$/);
	});

});

describe('la comida podrida (HERI-5, HERI-6)', () => {

	test('el nombre y la descripción | dicen que está podrida; la fresca, cuánto le falta', () => {
		expect(describirItem(jugador.inventarioComp.items.find((item) => item.id === 'bread'))).toContain('Fresh for about 10 days here. Keeps longer somewhere cold.');
		const pan = panPodrido();

		expect(pan.nombreConCantidad()).toBe('bread (rotten)');
		expect(describirItem(pan)).toContain('It\'s rotten: eating it will make you sick.');
	});

	test('la venda | dice qué quita', () => {
		expect(describirItem(jugador.inventarioComp.items.find((item) => item.id === 'bandage'))).toContain('Removes: bleeding.');
	});

	test('comer el pan podrido | pide confirmación; con No, el pan sigue ahí', () => {
		const pan = panPodrido();
		renderizar();
		teclear('E');

		fireEvent.click(within(screen.getByRole('listbox', { name: 'Items' })).getByRole('option', { name: /bread \(rotten\)/ }));

		expect(useStore.getState().ventana).toEqual({ tipo: 'comerPodrido', indice: jugador.inventarioComp.items.indexOf(pan) });
		expect(screen.getByText('The bread is rotten. Eat it anyway?')).toBeTruthy();
		fireEvent.click(screen.getByRole('button', { name: /^No/ }));
		expect(useStore.getState().ventana).toBeNull();
		expect(jugador.actividad).toBeUndefined();
		expect(jugador.inventarioComp.items).toContain(pan);
	});

	test('comer el pan podrido y confirmar | empieza a comerlo', () => {
		const pan = panPodrido();
		renderizar();
		teclear('E');
		fireEvent.click(within(screen.getByRole('listbox', { name: 'Items' })).getByRole('option', { name: /bread \(rotten\)/ }));

		fireEvent.click(screen.getByRole('button', { name: /^Yes/ }));

		expect(useStore.getState().ventana).toBeNull();
		expect(jugador.actividad).toMatchObject({ id: 'comer', item: pan.idInstancia });
	});

	test('el pan fresco | no pide confirmación', () => {
		renderizar();
		teclear('E');

		fireEvent.click(within(screen.getByRole('listbox', { name: 'Items' })).getByRole('option', { name: /bread/ }));

		expect(useStore.getState().ventana).toBeNull();
		expect(jugador.actividad).toMatchObject({ id: 'comer' });
	});

});

describe('el contenido (HERI-7)', () => {

	test('el jugador empieza con una venda, y el chamán goblin lleva 2', () => {
		expect(jugador.inventarioComp.items.find((item) => item.id === 'bandage').cantidad).toBe(1);
		expect(EntidadFactory.crearEntidad('goblin_shaman').inventarioComp.items.find((item) => item.id === 'bandage').cantidad).toBe(2);
	});

	test('recolectar una planta de milenrama | da milenrama y queda la planta cosechada', () => {
		tile(2, 1).feature = EntidadFactory.obtenerDefinicion('yarrow_plant');

		const { obtenidos } = completarRecoleccion(jugador, tile(2, 1), 'feature');

		expect(obtenidos.map((item) => item.id)).toEqual(['sprig_of_yarrow']);
		expect(tile(2, 1).feature?.id).toBe('picked_yarrow');
	});

});
