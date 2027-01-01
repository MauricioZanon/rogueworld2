import { fireEvent, render, screen, within } from '@testing-library/react';
import React from 'react';
import { MemoryRouter, Route } from 'react-router-dom';
import Actor from '../../src/entidades/Actor';
import { Actividades } from '../../src/entidades/actividades/Actividades';
import { aprenderRecetas } from '../../src/entidades/crafteo/conocimiento';
import { RegistroDeRecetas } from '../../src/entidades/crafteo/RegistroDeRecetas';
import Entidad from '../../src/entidades/Entidad';
import EntidadFactory from '../../src/entidades/EntidadFactory';
import { agregarAlInventario } from '../../src/entidades/inventario';
import Item from '../../src/entidades/Item';
import { Skills } from '../../src/entidades/skills/Skills';
import { experienciaParaNivel } from '../../src/entidades/skills/niveles';
import Mapa from '../../src/mapa/Mapa';
import { obtenerLocal } from '../../src/mapa/Posicion';
import Tile from '../../src/mapa/Tile';
import { IdEntidad } from '../../src/types/types';
import { useStore } from '../../src/store/store';
import { EventManager } from '../../src/utils/event-manager/eventManager';
import { Eventos } from '../../src/utils/eventos/Eventos';
import { calcularFOV } from '../../src/utils/FOV/FOV';
import { usarLuzNatural } from '../../src/utils/FOV/luz';
import RNG from '../../src/utils/RNG/RNG';
import { capturarTeclado, reiniciarTeclado } from '../../src/vistas/componentes/teclado';
import CapaDeVentanas from '../../src/vistas/gamescreen/components/CapaDeVentanas';
import { PISTA_PARA_APRENDER, categoriasDeLaPantalla, recetasParaLaPantalla } from '../../src/vistas/gamescreen/controllers/controlCrafteo';
import PlayerViewController from '../../src/vistas/gamescreen/controllers/PlayerViewController';
import { describirItem } from '../../src/vistas/gamescreen/utils/describirItem';
import { vistaDelPersonaje } from '../../src/vistas/gamescreen/utils/describirPersonaje';
import { escucharAprendizaje } from '../../src/vistas/gamescreen/utils/mensajesDeAprendizaje';
import { escucharActividades } from '../../src/vistas/gamescreen/utils/mensajesDeActividades';
import { escucharSkills } from '../../src/vistas/gamescreen/utils/mensajesDeSkills';
import { conTodoIluminado } from '../luzDePrueba';

conTodoIluminado();

/** Aprender recetas en la interfaz (spec `specs/archivo/22-aprender-recetas.md`, punto 5). En `z = 1`, todo pared salvo lo excavado. */

function tile(x: number, y: number): Tile {
	return Mapa.obtenerTile(obtenerLocal({ x, y, z: 1 }));
}

/** Los ids de los items nuevos no están en `IDS_ENTIDADES`: el código no los usa directamente. */
function darle(id: string, cantidad = 1): Item {
	return agregarAlInventario(jugador, EntidadFactory.crearItem(id as IdEntidad, cantidad));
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

function mensajes(): string[] {
	return useStore.getState().mensajesConsola.map((mensaje) => mensaje.getMensaje().map((parte) => parte.texto).join(''));
}

/** Como el game loop: avanza mientras el jugador tiene una actividad en curso (con un tope). */
function avanzarMientrasHaga(): void {
	for (let i = 0; i < 20000 && Actividades.enCurso(jugador); i++) {
		EventManager.avanzar({ pasosDeActividad: 20 });
	}
}

/** Abre el inventario, elige el manual y devuelve sus acciones. */
function accionesDelManual(): HTMLElement {
	renderizar();
	teclear('i');
	fireEvent.click(within(screen.getByRole('listbox', { name: 'Items' })).getByRole('option', { name: /fletcher's handbook/ }));
	return screen.getByRole('listbox', { name: 'Actions' });
}

beforeEach(() => {
	RNG.setSemilla('aprender en la interfaz');
	Mapa.reiniciar();
	Eventos.reiniciar();
	for (let x = 0; x <= 8; x++) {
		for (let y = 0; y <= 8; y++) {
			tile(x, y).terreno = EntidadFactory.obtenerDefinicion('dirt_floor');
			tile(x, y).actor = null;
		}
	}
	EventManager.reiniciar();
	jugador = EntidadFactory.crearEntidad('player');
	jugador.inventarioComp.items.length = 0;
	tile(4, 4).actor = jugador;
	useStore.getState().usarComoPlayer(jugador);
	useStore.setState({ mirada: null, accionPendiente: null, ventana: null, mensajesConsola: [] });
	calcularFOV(jugador);
	reiniciarTeclado();
	dejarDeEscuchar = [escucharSkills(), escucharAprendizaje(), escucharActividades()];
	EventManager.avanzar();
});

afterEach(() => {
	dejarDeEscuchar.forEach((dejar) => dejar());
});

describe('la pantalla de crafteo (API-1)', () => {

	test('con las recetas iniciales | no lista el arco; después de aprenderlo, sí', () => {
		const ids = (): string[] => recetasParaLaPantalla(jugador, { categoria: null, busqueda: '' }).map(({ id }) => id);

		expect(ids()).not.toContain('short_bow');
		expect(ids()).toHaveLength(59);
		aprenderRecetas(jugador, ['short_bow']);
		expect(ids()).toContain('short_bow');
	});

	test('las pestañas | son las categorías que tienen alguna receta conocida', () => {
		expect(categoriasDeLaPantalla(jugador)).toEqual([null, 'herramientas', 'ropa', 'comida', 'medicina', 'fuego', 'materiales', 'metales', 'construccion', 'muebles']);
		aprenderRecetas(jugador, ['short_bow']);
		expect(categoriasDeLaPantalla(jugador)).toEqual([null, 'herramientas', 'armas', 'ropa', 'comida', 'medicina', 'fuego', 'materiales', 'metales', 'construccion', 'muebles']);
	});

	test('en la ventana | dice cómo se aprenden otras', () => {
		renderizar();
		teclear('m');

		expect(PISTA_PARA_APRENDER).toBe('Learn new recipes by reading books and by practicing crafting skills.');
		expect(screen.getByText(PISTA_PARA_APRENDER)).toBeTruthy();
		expect(screen.queryByText('Short bow')).toBeNull();
	});

});

describe('leer desde el inventario (API-2)', () => {

	test('el manual | tiene Read', () => {
		darle('fletchers_handbook');

		const acciones = accionesDelManual();

		const leer = within(acciones).getByRole('option', { name: /Read/ });
		expect(leer.getAttribute('aria-disabled')).not.toBe('true');
	});

	test('a oscuras | Read está deshabilitada con el motivo', () => {
		usarLuzNatural(() => 0);
		calcularFOV(jugador);
		darle('fletchers_handbook');

		const leer = within(accionesDelManual()).getByRole('option', { name: /Read/ });

		expect(leer.getAttribute('aria-disabled')).toBe('true');
		expect(leer.getAttribute('title')).toBe('It\'s too dark to read.');
	});

	test('elegir Read | cierra la ventana y empieza a leer; al terminar, la consola dice qué aprendió', () => {
		const libro = darle('fletchers_handbook');

		fireEvent.click(within(accionesDelManual()).getByRole('option', { name: /Read/ }));

		expect(useStore.getState().ventana).toBeNull();
		expect(jugador.actividad).toMatchObject({ id: 'leer', item: libro.idInstancia });
		avanzarMientrasHaga();
		expect(mensajes()[0]).toBe('You learn to make arrows and a short bow.');
	});

	test('el modo usar | muestra lo que se lee, y elegirlo lo lee', () => {
		const libro = darle('fletchers_handbook');
		darle('stone');
		renderizar();

		teclear('a');

		const items = within(screen.getByRole('listbox', { name: 'Items' })).getAllByRole('option');
		expect(items).toHaveLength(1);
		fireEvent.click(items[0]);
		expect(jugador.actividad).toMatchObject({ id: 'leer', item: libro.idInstancia });
	});

	test('si no se puede | la consola dice por qué y no empieza', () => {
		darle('herbal');
		aprenderRecetas(jugador, ['yarrow_poultice', 'willow_tea']);
		renderizar();
		teclear('a');

		fireEvent.click(within(screen.getByRole('listbox', { name: 'Items' })).getAllByRole('option')[0]);

		expect(jugador.actividad).toBeUndefined();
	});

});

describe('la descripción (API-3)', () => {

	test('un libro | dice qué enseña, marcando lo conocido, que pide saber leer y cuánto tarda', () => {
		const libro = darle('fletchers_handbook');
		aprenderRecetas(jugador, ['arrows']);

		expect(describirItem(libro)).toEqual(expect.arrayContaining([
			'Teaches: arrows (known), short bow.',
			'You need to know how to read it.',
			'Reading it takes 1 h.',
		]));
	});

	test('un patrón | se entiende sin saber leer', () => {
		expect(describirItem(darle('leather_armor_pattern'))).toEqual(expect.arrayContaining([
			'Teaches: leather armor.',
			'Only pictures: anyone can follow it.',
			'Reading it takes 20 min.',
		]));
	});

});

describe('la consola (API-4)', () => {

	test('subir carpintería a 1 | avisa la skill y después la receta', () => {
		Skills.practicar(jugador, 'woodworking', experienciaParaNivel(1));

		expect(mensajes().slice(0, 2)).toEqual([
			'With practice, you figure out how to make a stone spear, arrows, a raft, a smoking rack, a drying rack, a wooden cart and a wooden shield.',
			'Your woodworking skill rises to 1.',
		]);
	});

	test('lo que aprenden los demás | no va a la consola', () => {
		const goblin: Entidad = EntidadFactory.crearEntidad('goblin');
		Eventos.emitir('aprenderRecetas', { actor: goblin, recetas: [RegistroDeRecetas.obtener('bandage')] });

		expect(mensajes()).toEqual([]);
	});

});

describe('la pantalla del personaje (API-5)', () => {

	test('una skill de crafteo | dice qué recetas enseña con la práctica, marcando las conocidas', () => {
		aprenderRecetas(jugador, ['arrows']);
		jugador.skills = { woodworking: 10, herbalism: 10 };

		const carpinteria = vistaDelPersonaje(jugador).find((linea) => linea.id === 'skill:woodworking');

		expect(carpinteria.detalle).toContain('Practice teaches: stone spear (level 1), arrows (level 1, known), raft (level 1), smoking rack (level 1), drying rack (level 1), wooden cart (level 1), wooden shield (level 1), short bow (level 2), loom (level 2), longbow (level 4), composite bow (level 7).');
		const herbolaria = vistaDelPersonaje(jugador).find((linea) => linea.id === 'skill:herbalism');
		expect(herbolaria.detalle.join(' ')).not.toContain('Practice teaches');
	});

});
