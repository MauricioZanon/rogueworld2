import { fireEvent, render, screen } from '@testing-library/react';
import React from 'react';
import { MemoryRouter, Route } from 'react-router-dom';
import Actor from '../../src/entidades/Actor';
import { Actividades } from '../../src/entidades/actividades/Actividades';
import { RegistroDeRecetas } from '../../src/entidades/crafteo/RegistroDeRecetas';
import Entidad from '../../src/entidades/Entidad';
import EntidadFactory from '../../src/entidades/EntidadFactory';
import { agregarAlInventario } from '../../src/entidades/inventario';
import Item from '../../src/entidades/Item';
import Mapa from '../../src/mapa/Mapa';
import { obtenerLocal } from '../../src/mapa/Posicion';
import Tile from '../../src/mapa/Tile';
import { IdEntidad } from '../../src/types/types';
import { useStore } from '../../src/store/store';
import { EventManager } from '../../src/utils/event-manager/eventManager';
import { Eventos } from '../../src/utils/eventos/Eventos';
import { calcularFOV } from '../../src/utils/FOV/FOV';
import RNG from '../../src/utils/RNG/RNG';
import { capturarTeclado, reiniciarTeclado } from '../../src/vistas/componentes/teclado';
import CapaDeVentanas from '../../src/vistas/gamescreen/components/CapaDeVentanas';
import { seccionesDeLaAyuda } from '../../src/vistas/gamescreen/controllers/ayuda';
import { COMANDOS_DEL_MENU, motivosDelMenuDeAcciones } from '../../src/vistas/gamescreen/controllers/menuDeAcciones';
import { GRUPO_FALTA, GRUPO_SE_PUEDE, recetasParaLaPantalla } from '../../src/vistas/gamescreen/controllers/controlCrafteo';
import PlayerViewController from '../../src/vistas/gamescreen/controllers/PlayerViewController';
import { teclasDe } from '../../src/vistas/gamescreen/controllers/teclas';
import { describirActividad } from '../../src/vistas/gamescreen/utils/describirActividad';
import { vistaDelPersonaje } from '../../src/vistas/gamescreen/utils/describirPersonaje';
import { escucharActividades } from '../../src/vistas/gamescreen/utils/mensajesDeActividades';
import { escucharCrafteos, mensajeDeCrafteo } from '../../src/vistas/gamescreen/utils/mensajesDeCrafteo';
import { conTodoIluminado } from '../luzDePrueba';
import { conociendoTodasLasRecetas } from '../recetasDePrueba';

conTodoIluminado();

/** El crafteo en la interfaz (spec `specs/archivo/21-recetas-y-crafteo.md`, punto 4). En `z = 1`, todo pared salvo lo excavado. */

function tile(x: number, y: number): Tile {
	return Mapa.obtenerTile(obtenerLocal({ x, y, z: 1 }));
}

function poner(x: number, y: number, terreno: IdEntidad, feature: IdEntidad | null = null): Tile {
	const elTile = tile(x, y);
	elTile.terreno = EntidadFactory.obtenerDefinicion(terreno);
	elTile.feature = feature ? EntidadFactory.obtenerDefinicion(feature) : null;
	return elTile;
}

/** Los ids de los items nuevos no están en `IDS_ENTIDADES`: el código no los usa directamente. */
function darle(id: string, cantidad = 1): Item {
	return agregarAlInventario(jugador, EntidadFactory.crearItem(id as IdEntidad, cantidad));
}

function materialesDelCuchillo(): void {
	darle('stone');
	darle('branch');
	darle('plant_fiber', 2);
}

let jugador: Actor;
let dejarDeEscuchar: (() => void)[];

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

function ultimoMensaje(): string | undefined {
	return useStore.getState().mensajesConsola[0]?.getMensaje().map((parte) => parte.texto).join('');
}

function mensajes(): string[] {
	return useStore.getState().mensajesConsola.map((mensaje) => mensaje.getMensaje().map((parte) => parte.texto).join(''));
}

function opcionesVisibles(): string[] {
	return screen.queryAllByRole('option').map((opcion) => opcion.querySelector('.opcion-texto').textContent);
}

/** Como el game loop: avanza mientras el jugador tiene una actividad en curso (con un tope). */
function avanzarMientrasHaga(): void {
	for (let i = 0; i < 20000 && Actividades.enCurso(jugador); i++) {
		EventManager.avanzar({ pasosDeActividad: 20 });
	}
}

beforeEach(() => {
	RNG.setSemilla('craftear en la interfaz');
	Mapa.reiniciar();
	Eventos.reiniciar();
	for (let x = 0; x <= 8; x++) {
		for (let y = 0; y <= 8; y++) {
			poner(x, y, 'dirt_floor');
			tile(x, y).actor = null;
		}
	}
	EventManager.reiniciar();
	// Estos tests miden las actividades de a un paso: los pasos grandes están en `pasosGrandes.test.ts`.
	EventManager.usarPasosGrandes(false);
	jugador = EntidadFactory.crearEntidad('player');
	jugador.inventarioComp.items.length = 0;
	conociendoTodasLasRecetas(jugador);
	tile(4, 4).actor = jugador;
	useStore.getState().usarComoPlayer(jugador);
	useStore.setState({ mirada: null, accionPendiente: null, construccion: null, ventana: null, mensajesConsola: [] });
	calcularFOV(jugador);
	reiniciarTeclado();
	dejarDeEscuchar = [escucharCrafteos(), escucharActividades()];
	EventManager.avanzar();
});

afterEach(() => {
	dejarDeEscuchar.forEach((dejar) => dejar());
});

describe('el comando craftear (CRI-1)', () => {

	test('las teclas | son m y &, está en la barra y en la ayuda, en Actions', () => {
		expect(teclasDe('craftear')).toEqual(['m', '&']);
		expect(COMANDOS_DEL_MENU).toContain('craftear');
		expect(motivosDelMenuDeAcciones().craftear).toBeUndefined();
		const acciones = seccionesDeLaAyuda().find(({ titulo }) => titulo === 'Actions');
		expect(acciones.lineas).toContainEqual({ nombre: 'Craft', teclas: ['m', '&'] });
	});

	test('m | abre la pantalla de crafteo, y Escape la cierra', () => {
		renderizar();

		teclear('m');

		expect(useStore.getState().ventana).toEqual({ tipo: 'crafteo' });
		expect(screen.getByRole('dialog', { name: 'Craft' })).toBeTruthy();
		teclear('Escape');
		expect(useStore.getState().ventana).toBeNull();
	});

	test('con la partida terminada | no se abre', () => {
		renderizar();
		EventManager.terminarPartida();

		teclear('m');

		expect(useStore.getState().ventana).toBeNull();
	});

});

describe('la pantalla (CRI-2)', () => {

	test('con lo necesario para el cuchillo | está en Can make; el arco, en Missing something, con su motivo', () => {
		materialesDelCuchillo();

		const recetas = recetasParaLaPantalla(jugador, { categoria: null, busqueda: '' });

		expect(recetas[0]).toMatchObject({ id: 'stone_knife', texto: 'Stone knife', grupo: GRUPO_SE_PUEDE });
		expect(recetas[0].motivo).toBeUndefined();
		expect(recetas.find(({ id }) => id === 'short_bow')).toMatchObject({
			grupo: GRUPO_FALTA, motivo: 'Missing: woodworking 1; a tool to cut (like a rusty dagger); 2 branches or a log or mushroom wood; 5 plant fibers.',
		});
		// Con lo mismo se hacen también una antorcha y un martillo de piedra.
		expect(recetas.filter(({ grupo }) => grupo === GRUPO_SE_PUEDE).map(({ id }) => id)).toEqual(['stone_knife', 'torch', 'stone_hammer']);
		expect(recetas).toHaveLength(RegistroDeRecetas.todas().length);
	});

	test('el detalle | dice qué es, qué gasta y qué pide, con ✓ o ✗, la skill y el tiempo', () => {
		darle('stone', 2);
		darle('branch');

		const hacha = recetasParaLaPantalla(jugador, { categoria: null, busqueda: '' }).find(({ id }) => id === 'stone_axe');

		expect(hacha.detalle).toEqual(expect.arrayContaining([
			'One-handed weapon: damage 2–6.',
			'Components:',
			'✓ 2 stones (2 nearby)',
			'✓ a branch (1 nearby)',
			'✗ 3 plant fibers (0 nearby)',
			'Needs:',
			'✗ a tool to cut (like a rusty dagger)',
			'Skill: woodworking (you have 0).',
			'Time: 15 min.',
		]));
	});

	test('el detalle de la fogata | dice dónde va, que da luz y para qué sirve', () => {
		const fogata = recetasParaLaPantalla(jugador, { categoria: 'fuego', busqueda: '' }).find(({ id }) => id === 'campfire');

		expect(fogata.detalle).toEqual(expect.arrayContaining([
			'Built on a free tile next to you.',
			'Gives light (radius 6).',
			expect.stringMatching(/^Needed nearby to make: piece of roasted meat, .*willow tea\.$/),
			'✗ something to light it with (like a tinderbox)',
		]));
	});

	test('en la ventana | primero las que se pueden, deshabilitadas las otras con el motivo', () => {
		materialesDelCuchillo();
		renderizar();
		teclear('m');

		expect(opcionesVisibles()[0]).toBe('Stone knife');
		const arco = screen.getAllByRole('option').find((opcion) => opcion.textContent.includes('Short bow'));
		expect(arco.getAttribute('aria-disabled')).toBe('true');
		expect(arco.getAttribute('title')).toMatch(/^Missing: woodworking 1/);
		expect(screen.getByText(GRUPO_SE_PUEDE)).toBeTruthy();
		expect(screen.getByText(GRUPO_FALTA)).toBeTruthy();
	});

	test('escribir axe | deja solo las hachas y los picos; Backspace borra', () => {
		renderizar();
		teclear('m');

		['a', 'x', 'e'].forEach(teclear);

		expect(opcionesVisibles()).toEqual([
			'Stone axe', 'Axe', 'Pickaxe', 'Bronze axe', 'Bronze pickaxe', 'Steel pickaxe', 'Felling axe', 'Battle axe', 'Adamantine axe', '3 throwing axes',
		]);
		teclear('Backspace');
		teclear('Backspace');
		teclear('Backspace');
		expect(opcionesVisibles()).toHaveLength(RegistroDeRecetas.todas().length);
	});

	test('una búsqueda sin resultados | lo dice', () => {
		renderizar();
		teclear('m');

		['z', 'z', 'z'].forEach(teclear);

		expect(opcionesVisibles()).toEqual([]);
		expect(screen.getByText('No recipes match.')).toBeTruthy();
	});

	test('lo que falta (MEN-7 de `specs/mejoras-menores.md`) | no va en la lista sino en el detalle, antes de qué es', () => {
		renderizar();
		teclear('m');

		const primera = screen.getAllByRole('option', { selected: true })[0];
		expect(primera.textContent).toBe('Stone knife');
		const lineas = Array.from(document.querySelectorAll('.lista-detalle > div')).map((linea) => linea.textContent);
		expect(lineas.slice(0, 2)).toEqual(['Components:', expect.stringMatching(/^✗ a stone/)]);
		expect(lineas.indexOf('Stone knife:')).toBeGreaterThan(lineas.findIndex((linea) => linea.startsWith('Time:')));
	});

	test('Shift+Tab (MEN-1) | pasa a la categoría anterior', () => {
		renderizar();
		teclear('m');
		const pestañas = screen.getAllByRole('tab').map((pestaña) => pestaña.textContent);

		fireEvent.keyDown(window, { key: 'Tab', code: 'Tab', shiftKey: true });

		expect(screen.getByRole('tab', { selected: true }).textContent).toBe(pestañas[pestañas.length - 1]);
	});

	test('Tab | pasa a la categoría siguiente; un clic en una pestaña la elige', () => {
		renderizar();
		teclear('m');

		teclear('Tab');

		expect(screen.getByRole('tab', { selected: true }).textContent).toBe('Tools');
		expect(opcionesVisibles()).toEqual([
			'Stone knife', 'Stone axe', 'Stone spear', 'Stone hammer', 'Fishing rod', 'Hammer', 'Cooking pot', 'Axe', 'Pickaxe', 'Bone needle', 'Skinning knife', 'Bronze axe', 'Bronze pickaxe',
			'Iron saw', 'Steel needle', 'Steel saw', 'Butcher\'s cleaver', 'Smithing hammer', 'Steel pickaxe', 'Felling axe',
		]);
		fireEvent.click(screen.getByRole('tab', { name: 'Food' }));
		expect(opcionesVisibles()).toEqual([
			'Piece of roasted meat', 'Piece of roasted fish', 'Roasted turnip', 'Fried egg', 'Flask of water', 'Flour', 'Porridge', 'Bread', 'Onion soup', '3 bowls of stew',
			'Wheel of cheese', 'Piece of smoked meat', '8 pieces of smoked meat',
			'Piece of smoked fish', '8 pieces of smoked fish', 'Piece of dried meat', '8 pieces of dried meat',
			'Handful of dried berries', '5 handfuls of dried berries', 'Piece of salted meat',
		]);
		fireEvent.click(screen.getByRole('tab', { name: 'All' }));
		expect(opcionesVisibles()).toHaveLength(RegistroDeRecetas.todas().length);
	});

});

describe('craftear desde la pantalla (CRI-3)', () => {

	test('elegir el cuchillo | cierra la pantalla y empieza a hacerlo; al terminar, la consola lo dice', () => {
		materialesDelCuchillo();
		renderizar();
		teclear('m');

		fireEvent.click(screen.getByText('Stone knife'));

		expect(useStore.getState().ventana).toBeNull();
		expect(jugador.actividad).toMatchObject({ id: 'craftear', receta: 'stone_knife' });
		avanzarMientrasHaga();
		expect(ultimoMensaje()).toBe('You make a stone knife.');
	});

	test('Enter | hace la resaltada', () => {
		materialesDelCuchillo();
		renderizar();
		teclear('m');

		teclear('Enter');

		expect(jugador.actividad).toMatchObject({ id: 'craftear', receta: 'stone_knife' });
	});

	test('una que no se puede | no se elige', () => {
		renderizar();
		teclear('m');

		fireEvent.click(screen.getByText('Stone knife'));

		expect(useStore.getState().ventana).toEqual({ tipo: 'crafteo' });
		expect(jugador.actividad).toBeUndefined();
	});

	test('con un enemigo a la vista | la consola lo dice y no empieza', () => {
		materialesDelCuchillo();
		const goblin: Entidad = EntidadFactory.crearEntidad('goblin');
		EventManager.quitar(goblin);
		tile(7, 7).actor = goblin;
		calcularFOV(jugador);
		renderizar();
		teclear('m');

		fireEvent.click(screen.getByText('Stone knife'));

		expect(jugador.actividad).toBeUndefined();
		expect(ultimoMensaje()).toBe('There are enemies in sight.');
	});

	test('la fogata con varios lugares libres | entra en el modo construir; una tecla de movimiento la pone ahí y repetirla la construye', () => {
		darle('log');
		darle('stone', 3);
		darle('tinderbox');
		renderizar();
		teclear('m');

		fireEvent.click(screen.getByText('Campfire'));

		expect(useStore.getState().ventana).toBeNull();
		expect(useStore.getState().construccion).toMatchObject({ receta: 'campfire' });
		expect(jugador.actividad).toBeUndefined();
		teclear('l');
		expect(useStore.getState().construccion.posicion).toEqual(tile(5, 4).posicion);
		expect(jugador.actividad).toBeUndefined();
		teclear('l');
		expect(useStore.getState().construccion).toBeNull();
		expect(jugador.actividad).toMatchObject({ id: 'craftear', receta: 'campfire', origen: { ...tile(5, 4).posicion } });
		avanzarMientrasHaga();
		expect(tile(5, 4).feature?.id).toBe('campfire');
		expect(ultimoMensaje()).toBe('You build a campfire.');
	});

	test('la fogata con un solo lugar libre | el cursor empieza ahí, y Enter la construye', () => {
		darle('log');
		darle('stone', 3);
		darle('tinderbox');
		[[3, 3], [4, 3], [5, 3], [3, 4], [3, 5], [4, 5], [5, 5]].forEach(([x, y]) => poner(x, y, 'dirt_wall'));
		calcularFOV(jugador);
		renderizar();
		teclear('m');

		fireEvent.click(screen.getByText('Campfire'));

		expect(useStore.getState().construccion).toMatchObject({ posicion: tile(5, 4).posicion, lugares: [tile(5, 4).posicion] });
		teclear('Enter');
		expect(jugador.actividad).toMatchObject({ receta: 'campfire', origen: { ...tile(5, 4).posicion } });
	});

	test('en el modo construir, Escape | sale sin construir', () => {
		darle('log');
		darle('stone', 3);
		darle('tinderbox');
		renderizar();
		teclear('m');
		fireEvent.click(screen.getByText('Campfire'));

		teclear('Escape');

		expect(useStore.getState().construccion).toBeNull();
		expect(jugador.actividad).toBeUndefined();
	});

});

describe('el panel y la consola (CRI-4)', () => {

	test('haciendo el cuchillo | el panel dice qué hace', () => {
		materialesDelCuchillo();
		renderizar();
		teclear('m');
		teclear('Enter');

		expect(describirActividad(jugador).nombre).toBe('Making a stone knife');
	});

	test('ver un goblin | la consola dice qué dejó de hacer y por qué', () => {
		materialesDelCuchillo();
		renderizar();
		teclear('m');
		teclear('Enter');
		EventManager.avanzar({ pasosDeActividad: 5 });
		const goblin: Entidad = EntidadFactory.crearEntidad('goblin');
		EventManager.quitar(goblin);
		tile(7, 7).actor = goblin;
		EventManager.avanzar({ pasosDeActividad: 5 });

		expect(mensajes()).toContain('You stop making a stone knife: you see a goblin.');
		expect(describirActividad(jugador).nombre).toBe('Make a stone knife');
	});

	test.each([
		['las flechas', 'arrows', [], 'You make 5 arrows.'],
		['la carne', 'piece_of_roasted_meat', [], 'You cook a piece of roasted meat.'],
		['la fogata', 'campfire', [], 'You build a campfire.'],
		['algo que no entra', 'stone_axe', [EntidadFactory.crearItem('stone_axe' as IdEntidad)], 'You make a stone axe. You can\'t carry a stone axe: it\'s on the ground.'],
	])('el mensaje de %s', (_caso, receta, enElSuelo, esperado) => {
		expect(mensajeDeCrafteo(RegistroDeRecetas.obtener(receta), enElSuelo)).toBe(esperado);
	});

	test('lo que craftean los demás | no va a la consola', () => {
		const goblin: Entidad = EntidadFactory.crearEntidad('goblin');
		Eventos.emitir('craftear', { actor: goblin, receta: RegistroDeRecetas.obtener('bandage'), obtenidos: [], enElSuelo: [] });

		expect(mensajes()).toEqual([]);
	});

});

describe('la pantalla del personaje (CRI-5)', () => {

	test('muestra el ritmo de crafteo y las skills de crafteo', () => {
		jugador.skills = { woodworking: 10, tailoring: 10, cooking: 10, herbalism: 10 };
		const lineas = vistaDelPersonaje(jugador);

		expect(lineas.find((linea) => linea.id === 'ritmoDeCrafteo')).toMatchObject({ grupo: 'Other', texto: 'Crafting speed 100' });
		['woodworking', 'tailoring', 'cooking', 'herbalism'].forEach((id) => {
			expect(lineas.find((linea) => linea.id === `skill:${ id }`)).toMatchObject({ grupo: 'Skills' });
		});
		expect(lineas.find((linea) => linea.id === 'skill:woodworking').detalle.join(' ')).toContain('when crafting its recipes');
	});

});
