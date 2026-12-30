import { act, fireEvent, render, screen, within } from '@testing-library/react';
import React from 'react';
import { MemoryRouter, Route } from 'react-router-dom';
import Actor from '../../src/entidades/Actor';
import { mercanciasDe, monedasDe } from '../../src/entidades/comercio';
import { nombreConOficio, saludoDe } from '../../src/entidades/conversacion';
import { conoceReceta } from '../../src/entidades/crafteo/conocimiento';
import { RegistroDeRecetas } from '../../src/entidades/crafteo/RegistroDeRecetas';
import EntidadFactory from '../../src/entidades/EntidadFactory';
import { agregarAlInventario } from '../../src/entidades/inventario';
import { cambiarReputacion } from '../../src/entidades/reputacion';
import { nombreDeDireccion, rumorPara, textoDeLaDistancia } from '../../src/entidades/rumores';
import Mapa from '../../src/mapa/Mapa';
import { obtenerLocal } from '../../src/mapa/Posicion';
import Tile from '../../src/mapa/Tile';
import { useStore } from '../../src/store/store';
import { IdEntidad } from '../../src/types/types';
import { EventManager } from '../../src/utils/event-manager/eventManager';
import { Eventos } from '../../src/utils/eventos/Eventos';
import { calcularFOV } from '../../src/utils/FOV/FOV';
import RNG from '../../src/utils/RNG/RNG';
import { Tiempo } from '../../src/utils/tiempo/Tiempo';
import { capturarTeclado, reiniciarTeclado } from '../../src/vistas/componentes/teclado';
import CapaDeVentanas from '../../src/vistas/gamescreen/components/CapaDeVentanas';
import { opcionesDelMenu } from '../../src/vistas/gamescreen/controllers/menuContextual';
import PlayerViewController from '../../src/vistas/gamescreen/controllers/PlayerViewController';
import { describirItem } from '../../src/vistas/gamescreen/utils/describirItem';
import { vistaDelPersonaje } from '../../src/vistas/gamescreen/utils/describirPersonaje';
import { describirTile } from '../../src/vistas/gamescreen/utils/describirTile';
import { escucharAldea } from '../../src/vistas/gamescreen/utils/mensajesDeAldea';
import { escucharAprendizaje } from '../../src/vistas/gamescreen/utils/mensajesDeAprendizaje';
import { escucharMonturas } from '../../src/vistas/gamescreen/utils/mensajesDeMonturas';
import { conTodoIluminado } from '../luzDePrueba';

conTodoIluminado();

/**
 * La interfaz de las aldeas (spec `specs/archivo/32-aldeas-npc-y-comercio.md`, punto 7). En `z = 1`, una sala de piso de tierra de (6, 8) a
 * (14, 12), rodeada de paredes con una puerta cerrada en (10, 7): el jugador está en (10, 10), el mercader al este, en
 * (11, 10), y el herrero al oeste, en (9, 10).
 */

function tile(x: number, y: number): Tile {
	return Mapa.obtenerTile(obtenerLocal({ x, y, z: 1 }));
}

function poner(x: number, y: number, terreno: IdEntidad): Tile {
	const elTile = tile(x, y);
	elTile.terreno = EntidadFactory.obtenerDefinicion(terreno);
	return elTile;
}

function npcEn(id: IdEntidad, x: number, y: number): Actor {
	const npc = EntidadFactory.crearEntidad(id, { nombre: 'Aldric' });
	EventManager.quitar(npc);
	tile(x, y).actor = npc;
	return npc;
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
	fireEvent.keyDown(window, { key: tecla, code: '', shiftKey: tecla.length === 1 && tecla !== tecla.toLowerCase() });
}

function mensajes(): string[] {
	return useStore.getState().mensajesConsola.map((mensaje) => mensaje.getMensaje().map((parte) => parte.texto).join(''));
}

function clic(destino: Tile): void {
	act(() => PlayerViewController.resolverClick(destino));
}

function dialogo(): HTMLElement {
	return screen.getByRole('dialog');
}

let jugador: Actor;
let mercader: Actor;
let herrero: Actor;
let dejarDeEscuchar: (() => void)[];

beforeEach(() => {
	RNG.setSemilla('aldea en la interfaz');
	Mapa.reiniciar();
	Eventos.reiniciar();
	EventManager.reiniciar();
	Tiempo.reiniciar();
	for (let x = 5; x <= 15; x++) {
		for (let y = 5; y <= 13; y++) {
			const dentro = x >= 6 && x <= 14 && y >= 8 && y <= 12;
			poner(x, y, dentro || y < 7 ? 'dirt_floor' : 'dirt_wall');
			tile(x, y).actor = null;
		}
	}
	poner(10, 7, 'closed_door');
	jugador = EntidadFactory.crearEntidad('player');
	jugador.inventarioComp.items.length = 0;
	agregarAlInventario(jugador, EntidadFactory.crearItem('coin', 200));
	tile(10, 10).actor = jugador;
	mercader = npcEn('merchant', 11, 10);
	herrero = npcEn('blacksmith', 9, 10);
	agregarAlInventario(mercader, EntidadFactory.crearItem('coin', 100));
	useStore.getState().usarComoPlayer(jugador);
	useStore.setState({ mirada: null, apuntado: null, accionPendiente: null, construccion: null, ventana: null, mensajesConsola: [] });
	calcularFOV(jugador);
	reiniciarTeclado();
	dejarDeEscuchar = [escucharAldea(), escucharAprendizaje()];
	EventManager.avanzar();
});

afterEach(() => dejarDeEscuchar.forEach((dejar) => dejar()));

afterAll(() => Tiempo.reiniciar());

describe('hablar (ALDI-1)', () => {

	test('el clic en el mercador de al lado | abre la conversación con su nombre, un saludo y Trade', () => {
		renderizar();

		clic(tile(11, 10));

		expect(dialogo()).toHaveAccessibleName('Aldric, the merchant');
		expect(dialogo()).toHaveTextContent(saludoDe(mercader));
		expect(within(dialogo()).getByRole('option', { name: /Trade/ })).not.toHaveAttribute('aria-disabled');
		expect(within(dialogo()).queryByRole('option', { name: /Learn/ })).toBeNull();
		expect(within(dialogo()).getByRole('option', { name: /Any news/ })).toBeInTheDocument();
		expect(within(dialogo()).getByRole('option', { name: /Goodbye/ })).toBeInTheDocument();
	});

	test('el clic en el herrero | la conversación tiene Learn (y Trade: también compra)', () => {
		renderizar();

		clic(tile(9, 10));

		expect(within(dialogo()).getByRole('option', { name: /Learn/ })).not.toHaveAttribute('aria-disabled');
	});

	test('moverse contra el mercader | abre la conversación sin consumir el turno', () => {
		renderizar();
		const turno = jugador.aiComp.proximoTurno;

		teclear('ArrowRight');

		expect(useStore.getState().ventana?.tipo).toBe('conversacion');
		expect(jugador.aiComp.proximoTurno).toBe(turno);
		expect(mercader.statsComp.salud.actual).toBe(EntidadFactory.crearEntidad('merchant').statsComp.salud.actual);
	});

	test('hablar va antes que atacar en el menú contextual, y atacar tiene el aviso', () => {
		const opciones = opcionesDelMenu(mercader.posicion);

		expect(opciones[0]).toMatchObject({ id: 'hablar', texto: 'Talk to the merchant' });
		expect(opciones[1]).toMatchObject({ id: 'atacar', detalle: ['The villagers will turn hostile.'] });
	});

	test('dormido | no se puede hablar: el clic lo dice', () => {
		Tiempo.fijarTranscurrido(11 * 3_600_000);
		mercader.aiComp.hogar = { ...mercader.posicion };
		renderizar();

		clic(tile(11, 10));

		expect(useStore.getState().ventana).toBeNull();
		expect(mensajes()[0]).toBe('The merchant is asleep.');
	});

	test('hostil | no hay acción de hablar', () => {
		cambiarReputacion(jugador, 'villagers', -50);

		expect(opcionesDelMenu(mercader.posicion).map(({ id }) => id)).not.toContain('hablar');
	});

});

describe('la conversación (ALDI-2)', () => {

	test('Any news? | nombra una locación con su dirección', () => {
		renderizar();
		clic(tile(11, 10));

		fireEvent.click(within(dialogo()).getByRole('option', { name: /Any news/ }));

		// Las locaciones de `specs/archivo/62-locaciones-por-nivel.md` tienen su propio dicho.
		expect(dialogo()).toHaveTextContent(/They say [a-z' ]+ to the (north|northeast|east|southeast|south|southwest|west|northwest), (not far|a fair walk|far) from here(, and that [a-z' ]+)?\./);
		expect(dialogo()).toHaveTextContent(rumorPara(mercader));
	});

	test('el posadero (LPB-4 de `specs/archivo/62-locaciones-por-nivel.md`) | Rent a bed cobra y lo cuenta la consola; pagada, dice por qué no', () => {
		tile(11, 10).actor = null;
		const posadero = npcEn('innkeeper', 11, 10);
		dejarDeEscuchar.push(escucharMonturas());
		renderizar();
		clic(tile(11, 10));

		fireEvent.click(within(dialogo()).getByRole('option', { name: /Rent a bed for the night \(5 c\)/ }));

		expect(monedasDe(jugador)).toBe(195);
		expect(monedasDe(posadero)).toBeGreaterThanOrEqual(5);
		expect(mensajes().join(' ')).toMatch(/bed/);
		expect(within(dialogo()).getByRole('option', { name: /Rent a bed/ })).toHaveAttribute('aria-disabled', 'true');
		expect(dialogo()).toHaveTextContent('You already paid for a bed.');
	});

	test('el hechicero (LPC-3) | abrir el cuarto sellado, con el motivo si no confía', () => {
		tile(11, 10).actor = null;
		npcEn('sorcerer', 11, 10);
		poner(6, 12, 'sealed_door');
		renderizar();
		clic(tile(11, 10));
		expect(within(dialogo()).getByRole('option', { name: /Ask to open the sealed room/ })).toHaveAttribute('aria-disabled', 'true');
		expect(dialogo()).toHaveTextContent('Learn from them first.');

		cambiarReputacion(jugador, 'sorcerers', 25);
		clic(tile(11, 10));
		fireEvent.click(within(dialogo()).getByRole('option', { name: /Ask to open the sealed room/ }));

		expect(tile(6, 12).terreno.id).toBe('closed_door');
	});

	test('Goodbye | cierra la conversación', () => {
		renderizar();
		clic(tile(11, 10));

		fireEvent.click(within(dialogo()).getByRole('option', { name: /Goodbye/ }));

		expect(useStore.getState().ventana).toBeNull();
	});

	test('las direcciones y las distancias de los rumores', () => {
		expect(nombreDeDireccion({ x: 0, y: 0 }, { x: 0, y: -10 })).toBe('north');
		expect(nombreDeDireccion({ x: 0, y: 0 }, { x: 10, y: 10 })).toBe('southeast');
		expect(nombreDeDireccion({ x: 0, y: 0 }, { x: -10, y: 1 })).toBe('west');
		expect(textoDeLaDistancia(100)).toBe('not far');
		expect(textoDeLaDistancia(300)).toBe('a fair walk');
		expect(textoDeLaDistancia(500)).toBe('far');
	});

});

describe('el comercio (ALDI-3)', () => {

	function abrirComercio(): void {
		renderizar();
		clic(tile(11, 10));
		fireEvent.click(within(dialogo()).getByRole('option', { name: /Trade/ }));
	}

	test('elegir Trade | abre la pantalla de dos columnas con las monedas de cada uno', () => {
		abrirComercio();

		expect(dialogo()).toHaveAccessibleName('Trade with Aldric, the merchant');
		expect(screen.getByRole('listbox', { name: 'Aldric, the merchant (buy)' })).toBeInTheDocument();
		expect(dialogo()).toHaveTextContent('200 coins');
		expect(dialogo()).toHaveTextContent(`${ monedasDe(mercader) } coins`);
	});

	test('comprar algo suelto | pasa el item y las monedas, avisa en la consola y deja la pantalla abierta', () => {
		const item = mercanciasDe(mercader).find((mercancia) => mercancia.cantidad === 1 && (mercancia.valor ?? 0) > 0);
		const antes = monedasDe(mercader);
		abrirComercio();
		const precio = Math.ceil(item.valor * mercader.comercio.venta);

		const opcion = within(screen.getByRole('listbox', { name: 'Aldric, the merchant (buy)' }))
			.getAllByRole('option', { name: new RegExp(`^. ${ item.nombreConCantidad() }`) })[0];
		expect(opcion).toHaveTextContent(`${ precio } c`);
		fireEvent.click(opcion);

		expect(jugador.inventarioComp.items).toContain(item);
		expect(monedasDe(jugador)).toBe(200 - precio);
		expect(monedasDe(mercader)).toBe(antes + precio);
		expect(useStore.getState().ventana?.tipo).toBe('comercio');
		expect(mensajes()[0]).toMatch(new RegExp(`^You buy (an? )?${ item.nombreConCantidad() } for ${ precio } coins\\.$`));
	});

	test('vender | pasa el item y las monedas', () => {
		const espada = agregarAlInventario(jugador, EntidadFactory.crearItem('short_sword'));
		abrirComercio();

		fireEvent.click(within(screen.getByRole('listbox', { name: 'You (sell)' })).getByRole('option', { name: /short sword/ }));

		expect(mercader.inventarioComp.items).toContain(espada);
		expect(monedasDe(jugador)).toBe(200 + 22);
		expect(mensajes()[0]).toBe('You sell a short sword for 22 coins.');
	});

	test('sin monedas | deshabilitado con el motivo', () => {
		jugador.inventarioComp.items.length = 0;
		abrirComercio();

		const opciones = within(screen.getByRole('listbox', { name: 'Aldric, the merchant (buy)' })).getAllByRole('option');
		opciones.forEach((opcion) => {
			expect(opcion).toHaveAttribute('aria-disabled', 'true');
			expect(opcion.getAttribute('title')).toMatch(/^You need \d+ coins; you have 0\.$/);
		});
	});

	test('un goblin que aparece mientras se comercia | cierra la pantalla con su aviso', () => {
		const item = mercanciasDe(mercader).find((mercancia) => mercancia.cantidad === 1 && (mercancia.valor ?? 0) > 0);
		const goblin = EntidadFactory.crearEntidad('goblin');
		tile(10, 6).actor = goblin;
		goblin.aiComp.estadoActual = 'combat';
		goblin.aiComp.ultimaPosicionVista = { ...jugador.posicion };
		abrirComercio();

		fireEvent.click(within(screen.getByRole('listbox', { name: 'Aldric, the merchant (buy)' }))
			.getAllByRole('option', { name: new RegExp(`^. ${ item.nombreConCantidad() }`) })[0]);

		expect(jugador.inventarioComp.items).toContain(item);
		expect(useStore.getState().ventana).toBeNull();
		expect(mensajes()[0]).toBe('You stop: you see a goblin.');
	});

	test('cerrar el comercio | vuelve a la conversación', () => {
		abrirComercio();

		teclear('Escape');

		expect(useStore.getState().ventana?.tipo).toBe('conversacion');
	});

});

describe('las lecciones (ALDI-4)', () => {

	function abrirLecciones(): void {
		renderizar();
		clic(tile(9, 10));
		fireEvent.click(within(dialogo()).getByRole('option', { name: /Learn/ }));
	}

	test('lista las recetas y las skills que enseña, con el precio, y las monedas del jugador', () => {
		abrirLecciones();

		expect(dialogo()).toHaveAccessibleName('Learn from Aldric, the blacksmith');
		const opciones = within(dialogo()).getAllByRole('option');
		expect(opciones).toHaveLength(herrero.maestro.recetas.length + herrero.maestro.skills.length);
		expect(within(dialogo()).getByRole('option', { name: /smithing 1 \(15 c, 30 min\)/i })).toBeInTheDocument();
		expect(dialogo()).toHaveTextContent('You have 200 coins.');
	});

	test('aprender una receta | la conoce, paga y la consola dice quién se la enseñó', () => {
		const id = herrero.maestro.recetas.find((receta) => !conoceReceta(jugador, RegistroDeRecetas.obtener(receta)));
		const receta = RegistroDeRecetas.obtener(id);
		abrirLecciones();

		const indice = herrero.maestro.recetas.indexOf(id);
		fireEvent.click(within(dialogo()).getAllByRole('option')[indice]);

		expect(conoceReceta(jugador, receta)).toBe(true);
		expect(monedasDe(jugador)).toBe(200 - (10 + 10 * (receta.nivel ?? 0)));
		expect(mensajes()[0]).toMatch(/^The blacksmith teaches you to make .+\.$/);
		expect(within(dialogo()).getAllByRole('option')[indice]).toHaveAttribute('aria-disabled', 'true');
	});

	test('tomar una lección | cierra la ventana, paga y empieza a practicar', () => {
		abrirLecciones();

		fireEvent.click(within(dialogo()).getByRole('option', { name: /smithing 1/i }));

		expect(useStore.getState().ventana).toBeNull();
		expect(jugador.actividad).toMatchObject({ id: 'leccion', recurso: 'smithing', nivel: 1 });
		expect(monedasDe(jugador)).toBe(200 - 15);
		expect(mensajes()[0]).toBe('You pay the blacksmith 15 coins for a lesson in smithing.');
	});

});

describe('la confirmación de atacar (ALDI-5)', () => {

	test('atacar desde el menú | pregunta antes; con Yes, lo ataca y la consola avisa que los aldeanos se vuelven hostiles', () => {
		renderizar();
		act(() => PlayerViewController.resolverClickDerecho(tile(11, 10), { x: 10, y: 10, ancho: 800, alto: 600 }));
		fireEvent.click(within(dialogo()).getByRole('option', { name: /Attack/ }));

		expect(screen.getByText('Attack the merchant? The villagers will turn hostile.')).toBeInTheDocument();
		fireEvent.click(screen.getByRole('button', { name: /Yes/ }));

		expect(jugador.reputacion).toEqual({ villagers: -50 });
		expect(mensajes()).toContain('The villagers are now hostile to you.');
	});

});

describe('los avisos de la reputación (RB-10 de specs/archivo/reputacion-bidireccional.md)', () => {

	test('cada cambio de actitud se avisa; sin cambio de actitud, o con una facción implacable, no', () => {
		cambiarReputacion(jugador, 'goblins', 30);
		cambiarReputacion(jugador, 'goblins', 50);
		cambiarReputacion(jugador, 'goblins', 10);
		cambiarReputacion(jugador, 'goblins', -40);
		cambiarReputacion(jugador, 'goblins', -50);
		cambiarReputacion(jugador, 'undead', 100);

		expect(mensajes()).toEqual(expect.arrayContaining([
			'The goblins are no longer hostile to you.',
			'The goblins are now your allies.',
			'The goblins are no longer your allies.',
			'The goblins are now hostile to you.',
		]));
		expect(mensajes().filter((mensaje) => /goblins|undead/.test(mensaje))).toHaveLength(4);
	});

});

describe('las descripciones (ALDI-6)', () => {

	test('el mercader | con su nombre; de noche, en su cama, dormido', () => {
		expect(describirTile(tile(11, 10), jugador.visionComp, jugador)[0]).toBe('Aldric, the merchant');
		expect(nombreConOficio(mercader)).toBe('Aldric, the merchant');

		Tiempo.fijarTranscurrido(11 * 3_600_000);
		mercader.aiComp.hogar = { ...mercader.posicion };

		expect(describirTile(tile(11, 10), jugador.visionComp, jugador)[0]).toBe('Aldric, the merchant (asleep)');
	});

	test('un item con valor | dice cuánto vale; las monedas y lo que no vale, no', () => {
		expect(describirItem(EntidadFactory.crearItem('short_sword'))).toContain('Value: 110 coins.');
		expect(describirItem(EntidadFactory.crearItem('arrow', 5))).toContain('Value: 1 coin each.');
		expect(describirItem(EntidadFactory.crearItem('coin', 5)).some((linea) => linea.startsWith('Value'))).toBe(false);
		expect(describirItem(EntidadFactory.crearItem('stone')).some((linea) => linea.startsWith('Value'))).toBe(false);
	});

	test('la pantalla del personaje | la reputación con cada facción que no es implacable (RB-13)', () => {
		const reputacion = (): string[] => vistaDelPersonaje(jugador).filter(({ grupo }) => grupo === 'Reputation').map(({ texto }) => texto);

		expect(reputacion()).toEqual(['Goblins: -50 (hostile)', 'Villagers: 0 (neutral)', 'Animals: 0 (neutral)', 'Bandits: -50 (hostile)', 'Sorcerers: 0 (neutral)']);

		cambiarReputacion(jugador, 'villagers', -50);

		expect(reputacion()).toContain('Villagers: -50 (hostile)');
	});

});
