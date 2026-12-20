import { act, fireEvent, render, screen, within } from '@testing-library/react';
import React from 'react';
import { MemoryRouter, Route } from 'react-router-dom';
import Acciones from '../../src/entidades/acciones/Acciones';
import { golpear } from '../../src/entidades/acciones/golpear';
import Actor from '../../src/entidades/Actor';
import { resistenciaDeParte } from '../../src/entidades/cuerpo';
import { Efectos } from '../../src/entidades/efectos/Efectos';
import EntidadFactory from '../../src/entidades/EntidadFactory';
import { agregarAlInventario } from '../../src/entidades/inventario';
import Item from '../../src/entidades/Item';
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
import SideBarVC from '../../src/vistas/gamescreen/components/SideBarVC';
import { usarItem } from '../../src/vistas/gamescreen/controllers/controlInventario';
import PlayerViewController from '../../src/vistas/gamescreen/controllers/PlayerViewController';
import { TECLAS_POR_DEFECTO, usarTeclas } from '../../src/vistas/gamescreen/controllers/teclas';
import { CONSEJOS } from '../../src/vistas/gamescreen/utils/consejos';
import { lineasDelCuerpo } from '../../src/vistas/gamescreen/utils/describirCuerpo';
import { describirItem } from '../../src/vistas/gamescreen/utils/describirItem';
import { describirParaElJugador } from '../../src/vistas/gamescreen/utils/describirTile';
import { escucharCombate } from '../../src/vistas/gamescreen/utils/mensajesDeCombate';
import { escucharEfectos } from '../../src/vistas/gamescreen/utils/mensajesDeEfectos';
import { escucharItems } from '../../src/vistas/gamescreen/utils/mensajesDeItems';
import { sincronizarSidebar } from '../../src/vistas/gamescreen/utils/sincronizarSidebar';
import { dadosFijos } from '../dadosFijos';
import { conTodoIluminado } from '../luzDePrueba';
import { yaLoDescubrio } from '../sigiloDePrueba';

conTodoIluminado();

/** El cuerpo y el dolor en la interfaz (spec `specs/archivo/50-partes-del-cuerpo.md`, punto 8). */

const HORA = 3_600_000;

let jugador: Actor;
let dejarDeEscuchar: (() => void)[];

function tile(x: number, y: number): Tile {
	return Mapa.obtenerTile(obtenerLocal({ x, y, z: 1 }));
}

function crearEn(id: string, x: number, y: number): Actor {
	const actor = EntidadFactory.crearEntidad(id as IdEntidad) as Actor;
	tile(x, y).actor = actor;
	yaLoDescubrio(actor);
	return actor;
}

function darle(id: string, cantidad = 1): Item {
	return agregarAlInventario(jugador, EntidadFactory.crearItem(id as IdEntidad, cantidad));
}

function indiceDe(item: Item): number {
	return jugador.inventarioComp.items.indexOf(item);
}

/** Deja la parte con esa fracción de su resistencia de daño. */
function lastimar(actor: Actor, parte: string, fraccion: number): void {
	actor.partes = { ...actor.partes, [parte]: fraccion * resistenciaDeParte(actor, parte) };
}

function mensajes(): string[] {
	return useStore.getState().mensajesConsola.map((mensaje) => mensaje.getMensaje().map((parte) => parte.texto).join(''));
}

function renderizar(): void {
	capturarTeclado((evento) => PlayerViewController.resolverKeyDown(evento, jest.fn()), { alFondo: true });
	render(
		<MemoryRouter initialEntries={ ['/game screen'] }>
			<Route path="/game screen">
				<SideBarVC />
				<CapaDeVentanas />
			</Route>
		</MemoryRouter>
	);
}

function teclear(tecla: string): void {
	fireEvent.keyDown(window, { key: tecla, code: '' });
}

beforeEach(() => {
	RNG.setSemilla('el cuerpo en la interfaz');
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
	EventManager.agregar(jugador);
	useStore.getState().usarComoPlayer(jugador);
	useStore.setState({ mirada: null, accionPendiente: null, ventana: null, mensajesConsola: [], partidaTerminada: false });
	calcularFOV(jugador);
	reiniciarTeclado();
	usarTeclas(TECLAS_POR_DEFECTO);
	dejarDeEscuchar = [escucharEfectos(), escucharCombate(), escucharItems()];
});

afterEach(() => dejarDeEscuchar.forEach((dejar) => dejar()));

describe('el sidebar (PCI-1)', () => {

	test('todo sano | Body: unhurt, sin dolor', () => {
		renderizar();
		act(() => sincronizarSidebar());

		expect(screen.getByText('Body: unhurt')).toBeInTheDocument();
		expect(screen.queryByText(/^Pain/)).toBeNull();
	});

	test('el brazo izquierdo sangrando | L. arm: hurt, bleeding, una sola vez', () => {
		lastimar(jugador, 'left_arm', 0.3);
		Efectos.aplicar(jugador, 'bleeding', { parte: 'left_arm' });
		renderizar();
		act(() => sincronizarSidebar());

		const linea = document.querySelector('.parte-del-cuerpo');
		expect(linea).toHaveTextContent('L. arm: hurt, bleeding');
		expect(linea).toHaveAttribute('title', expect.stringContaining('-1 accuracy.'));
		// La consola también lo nombra.
		const estado = within(document.querySelector<HTMLElement>('.estado-jugador'));
		expect(estado.getAllByText('bleeding')).toHaveLength(1);
		expect(estado.getByText('bleeding')).toHaveAttribute('title', expect.stringContaining('Treat it with a bandage'));
		expect(screen.queryByText('Body: unhurt')).toBeNull();
	});

	test('una pierna malherida y un brazo entablillado | cada una en su línea, con lo que falta', () => {
		lastimar(jugador, 'left_leg', 0.6);
		Efectos.aplicar(jugador, 'splinted', { parte: 'right_arm' });
		Efectos.avanzar(jugador, 4 * 24 * HORA);
		renderizar();
		act(() => sincronizarSidebar());

		expect([...document.querySelectorAll('.parte-del-cuerpo')].map((linea) => linea.textContent)).toEqual([
			'R. arm: broken, splinted (6 days)', 'L. leg: badly hurt',
		]);
		expect(document.querySelectorAll('.parte-del-cuerpo')[1]).toHaveAttribute('title', expect.stringContaining('-25 speed, can\'t run.'));
	});

	test('con dolor 45 | Pain: severe, con lo que impide y lo que lo calma', () => {
		jugador.dolor = 45;
		renderizar();
		act(() => sincronizarSidebar());

		const dolor = screen.getByText('Pain: severe');
		expect(dolor).toHaveAttribute('title', expect.stringContaining('You can\'t rest.'));
		expect(dolor).toHaveAttribute('title', expect.stringContaining('willow bark'));
	});

});

describe('la pantalla del personaje (PCI-2)', () => {

	test('cada parte | su estado, su armadura, lo que cambia y cuánto falta para curarse', () => {
		expect(Acciones.equipar(jugador, darle('leather_trousers'))).toBe(true);
		lastimar(jugador, 'left_leg', 0.6);

		const lineas = lineasDelCuerpo(jugador);

		expect(lineas.map(({ texto }) => texto)).toEqual([
			'Head: unhurt · armor 0', 'Torso: unhurt · armor 0', 'Left arm: unhurt · armor 0', 'Right arm: unhurt · armor 0',
			'Left leg: badly hurt · armor 1', 'Right leg: unhurt · armor 1', 'Pain: none',
		]);
		expect(lineas[4].detalle).toEqual([
			'Damage: 18 of 30.', '-25 speed, can\'t run.', 'Its wounds will heal in about 4 days, sooner if you sleep or bandage it.',
		]);
	});

	test('una parte sin daño que sangra | no dice que está sana', () => {
		Efectos.aplicar(jugador, 'bleeding', { parte: 'left_arm' });

		expect(lineasDelCuerpo(jugador).find(({ id }) => id === 'parte:left_arm').texto).toBe('Left arm: bleeding · armor 0');
	});

	test('una parte fracturada | dice que no se cura sin una férula', () => {
		Efectos.aplicar(jugador, 'fractured', { parte: 'right_arm' });

		const { texto, detalle } = lineasDelCuerpo(jugador).find(({ id }) => id === 'parte:right_arm');

		expect(texto).toBe('Right arm: broken · armor 0');
		expect(detalle.join(' ')).toContain('can\'t use two-handed weapons');
		expect(detalle.join(' ')).toContain('It won\'t heal until you put a splint on it.');
	});

});

describe('la consola (PCI-3)', () => {

	test('el golpe del lobo | dice dónde pegó', () => {
		const lobo = crearEn('wolf', 2, 1);

		Acciones.atacar(lobo, tile(1, 1), dadosFijos({ tirada: 5, parte: 'left_leg' }));

		expect(mensajes()[0]).toMatch(/^The wolf bites your left leg: \d damage\.$/);
	});

	test('el golpe del jugador | dice la parte; si falla, no', () => {
		crearEn('goblin', 2, 1);

		Acciones.atacar(jugador, tile(2, 1), dadosFijos({ tirada: 1, parte: 'head' }));
		Acciones.atacar(jugador, tile(2, 1), dadosFijos({ acierto: 0.99 }));

		expect(mensajes()).toEqual(['You miss the goblin.', 'You hit the goblin in the head: 1 damage.']);
	});

	test('una fractura | la del jugador y la de un goblin', () => {
		const goblin = crearEn('goblin', 2, 1);
		const resultado = { acerto: true, critico: true, tirada: 2, daño: 2, absorbido: 0, efectos: [] as string[] };
		const datos = { tipo: 'cuerpoACuerpo', skill: 'unarmed', tipoDeDaño: 'contundente' } as const;

		golpear(goblin, tile(1, 1), { ...resultado, parte: 'right_arm' }, datos);
		golpear(jugador, tile(2, 1), { ...resultado, parte: 'left_leg' }, datos);

		expect(mensajes()).toContain('Your right arm is broken! Treat it with a splint.');
		expect(mensajes()).toContain('The goblin\'s leg breaks.');
		expect(mensajes().join(' ')).not.toContain('fractured');
	});

	test('un efecto de una parte | la nombra al empezar, al empeorar y al terminar', () => {
		Efectos.aplicar(jugador, 'wounded', { parte: 'left_arm' });
		Efectos.avanzar(jugador, HORA);
		Efectos.quitar(jugador, 'infected');

		expect(mensajes().reverse()).toEqual([
			expect.stringMatching(/^Your left arm is wounded\. Treat it with/),
			expect.stringMatching(/^Your left arm is now infected\. Treat it with/),
			'Your left arm is no longer infected.',
		]);
	});

	test('paralizado por el dolor | lo dice', () => {
		Eventos.emitir('paralizado', { actor: jugador });

		expect(mensajes()).toEqual(['The pain is too much. You can\'t move.']);
	});

});

describe('mirar a otro (PCI-4)', () => {

	test('un goblin con la pierna malherida y un brazo inutilizado | limping, one arm hanging', () => {
		const goblin = crearEn('goblin', 2, 1);
		expect(describirParaElJugador(goblin.posicion, jugador)[0]).not.toContain('limping');
		lastimar(goblin, 'left_leg', 0.5);
		lastimar(goblin, 'left_arm', 1);

		expect(describirParaElJugador(goblin.posicion, jugador)[0]).toContain('limping, one arm hanging');
	});

});

describe('elegir la parte (PCI-5)', () => {

	let venda: Item;

	beforeEach(() => {
		venda = jugador.inventarioComp.items.find(({ id }) => id === 'bandage') ?? darle('bandage', 3);
		Efectos.aplicar(jugador, 'bleeding', { parte: 'left_leg' });
		Efectos.aplicar(jugador, 'bleeding', { parte: 'left_arm' });
		renderizar();
	});

	const sangran = (): string[] => Efectos.activos(jugador).filter(({ id }) => id === 'bleeding').map(({ parte }) => parte);

	test('una venda con dos partes sangrando | pregunta cuál; la letra la elige', () => {
		const antes = venda.cantidad;
		act(() => usarItem(indiceDe(venda)));

		const lista = within(screen.getByRole('dialog', { name: 'Use the bandage on…' }));
		expect(lista.getAllByRole('option').map((opcion) => opcion.textContent)).toEqual(['a) Left arm: bleeding', 'b) Left leg: bleeding']);
		expect(venda.cantidad).toBe(antes);
		teclear('b');

		expect(sangran()).toEqual(['left_arm']);
		expect(venda.cantidad).toBe(antes - 1);
		expect(useStore.getState().ventana).toBeNull();
		expect(mensajes()).toContain('You use: bandage, on your left leg.');
	});

	test('con las flechas y con un clic | también', () => {
		act(() => usarItem(indiceDe(venda)));
		teclear('ArrowDown');
		teclear('Enter');
		expect(sangran()).toEqual(['left_arm']);

		act(() => Efectos.aplicar(jugador, 'bleeding', { parte: 'torso' }));
		act(() => usarItem(indiceDe(venda)));
		fireEvent.click(screen.getByRole('option', { name: /Torso/ }));
		expect(sangran()).toEqual(['left_arm']);
	});

	test('Escape | cancela sin gastar nada', () => {
		const antes = venda.cantidad;
		act(() => usarItem(indiceDe(venda)));
		teclear('Escape');

		expect(useStore.getState().ventana).toBeNull();
		expect(venda.cantidad).toBe(antes);
		expect(sangran()).toHaveLength(2);
	});

	test('con una sola | no pregunta', () => {
		act(() => {
			Efectos.quitar(jugador, 'bleeding', { parte: 'left_leg' });
		});

		act(() => usarItem(indiceDe(venda)));

		expect(useStore.getState().ventana).toBeNull();
		expect(sangran()).toEqual([]);
	});

});

describe('los items y los consejos (PCA-3 y PCI-6)', () => {

	test('una armadura dice qué cubre; la férula, en qué convierte la fractura', () => {
		expect(describirItem(darle('chain_mail'))).toContain('Covers: torso, arms.');
		expect(describirItem(darle('leather_cap'))).toContain('Covers: head.');
		expect(describirItem(darle('splint')).join(' ')).toContain('Turns fractured into splinted (10 days)');
	});

	test('la primera fractura y el primer dolor fuerte | tienen su consejo', () => {
		const fractura = CONSEJOS.find(({ id }) => id === 'fractura');
		const dolor = CONSEJOS.find(({ id }) => id === 'dolor');
		expect(fractura.texto).toBe('Tip: A broken limb won\'t heal on its own. Craft a splint from branches and fiber.');
		if (!('condicion' in dolor.disparador)) throw new Error('El consejo del dolor va por condición');
		const contexto = { momento: 'Day', momentoAnterior: 'Day' };
		jugador.dolor = 39;
		expect(dolor.disparador.condicion(jugador, contexto)).toBe(false);
		jugador.dolor = 40;
		expect(dolor.disparador.condicion(jugador, contexto)).toBe(true);
	});

});
