import { fireEvent, render } from '@testing-library/react';
import React from 'react';
import { MemoryRouter, Route } from 'react-router-dom';
import Morir from '../../src/entidades/acciones/Morir';
import { Actividades } from '../../src/entidades/actividades/Actividades';
import Actor from '../../src/entidades/Actor';
import EntidadFactory from '../../src/entidades/EntidadFactory';
import { agregarAlInventario } from '../../src/entidades/inventario';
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
import { opcionesDelMenu } from '../../src/vistas/gamescreen/controllers/menuContextual';
import PlayerViewController from '../../src/vistas/gamescreen/controllers/PlayerViewController';
import { describirTile } from '../../src/vistas/gamescreen/utils/describirTile';
import { escucharActividades } from '../../src/vistas/gamescreen/utils/mensajesDeActividades';
import { escucharRecolecciones } from '../../src/vistas/gamescreen/utils/mensajesDeRecoleccion';
import { conTodoIluminado } from '../luzDePrueba';
import { yaLoDescubrio } from '../sigiloDePrueba';

conTodoIluminado();

/** La fauna y la caza en la interfaz (spec `specs/archivo/fauna-y-caza.md`, punto 6). En `z = 1`, todo pared salvo lo excavado. */

function tile(x: number, y: number): Tile {
	return Mapa.obtenerTile(obtenerLocal({ x, y, z: 1 }));
}

/** Un actor quieto en el tile, fuera de la cola: su IA no actúa. */
function quietoEn(id: IdEntidad, x: number, y: number): Actor {
	const actor = EntidadFactory.crearEntidad(id);
	EventManager.quitar(actor);
	tile(x, y).actor = actor;
	return actor;
}

function mensajes(): string[] {
	return useStore.getState().mensajesConsola.map((mensaje) => mensaje.getMensaje().map((parte) => parte.texto).join(''));
}

function renderizar(): void {
	capturarTeclado((evento) => PlayerViewController.resolverKeyDown(evento, jest.fn()), { alFondo: true });
	render(
		<MemoryRouter initialEntries={ ['/game screen'] }>
			<Route path="/game screen" component={ CapaDeVentanas } />
		</MemoryRouter>
	);
}

let jugador: Actor;
let dejarDeEscuchar: (() => void)[];

beforeEach(() => {
	RNG.setSemilla('fauna en la interfaz');
	Mapa.reiniciar();
	Eventos.reiniciar();
	for (let x = 0; x <= 8; x++) {
		for (let y = 0; y <= 8; y++) {
			tile(x, y).terreno = EntidadFactory.obtenerDefinicion('piso_tierra');
			tile(x, y).actor = null;
		}
	}
	EventManager.reiniciar();
	jugador = EntidadFactory.crearEntidad('jugador');
	jugador.inventarioComp.items.length = 0;
	tile(4, 4).actor = jugador;
	useStore.getState().usarComoPlayer(jugador);
	useStore.setState({ mirada: null, accionPendiente: null, ventana: null, mensajesConsola: [] });
	calcularFOV(jugador);
	reiniciarTeclado();
	dejarDeEscuchar = [escucharRecolecciones(), escucharActividades()];
	EventManager.avanzar();
});

afterEach(() => {
	dejarDeEscuchar.forEach((dejar) => dejar());
});

describe('la descripción de un animal (FAUI-1)', () => {

	test('un ciervo tranquilo | dice que no es hostil', () => {
		const ciervo = quietoEn('ciervo', 6, 4);

		expect(describirTile(tile(6, 4), jugador.visionComp, jugador)).toContain('Not hostile');
		expect(ciervo.aiComp.agresores).toBeUndefined();
	});

	test('un ciervo provocado y un lobo | no lo dicen', () => {
		const ciervo = quietoEn('ciervo', 6, 4);
		ciervo.aiComp.agresores = [jugador.idInstancia];
		quietoEn('lobo', 6, 6);

		expect(describirTile(tile(6, 4), jugador.visionComp, jugador)).not.toContain('Not hostile');
		expect(describirTile(tile(6, 6), jugador.visionComp, jugador)).not.toContain('Not hostile');
	});

	test('el propio jugador | no lo dice', () => {
		expect(describirTile(tile(4, 4), jugador.visionComp, jugador)).not.toContain('Not hostile');
	});

});

describe('el menú contextual (FAUI-2)', () => {

	test('un ciervo al lado | Attack the deer, sin motivo', () => {
		const ciervo = yaLoDescubrio(quietoEn('ciervo', 5, 4));

		expect(opcionesDelMenu(ciervo.posicion).find((opcion) => opcion.id === 'atacar')).toMatchObject({ texto: 'Attack the deer', motivo: undefined });
	});

	test('un ciervo muerto al lado, con una daga | Butcher the deer corpse con G', () => {
		agregarAlInventario(jugador, EntidadFactory.crearItem('daga_oxidada'));
		Morir(quietoEn('ciervo', 5, 4));

		expect(opcionesDelMenu(tile(5, 4).posicion).find((opcion) => opcion.id === 'recolectar'))
			.toMatchObject({ texto: 'Butcher the deer corpse', teclas: ['G'], motivo: undefined });
	});

	test('sin nada que corte | la opción está deshabilitada con el motivo', () => {
		Morir(quietoEn('ciervo', 5, 4));

		expect(opcionesDelMenu(tile(5, 4).posicion).find((opcion) => opcion.id === 'recolectar').motivo)
			.toBe('You need something to cut with, like a rusty dagger.');
	});

});

describe('carnear desde la interfaz (FAUI-3)', () => {

	test('G al lado de un cadáver | empieza a carnear y, al terminar, la consola lo cuenta', () => {
		renderizar();
		agregarAlInventario(jugador, EntidadFactory.crearItem('daga_oxidada'));
		Morir(quietoEn('conejo', 5, 4));

		fireEvent.keyDown(window, { key: 'G', shiftKey: true });
		expect(jugador.actividad).toMatchObject({ id: 'recolectar', parte: 'item', recurso: 'cadaver_conejo' });
		expect(Actividades.nombres(jugador.actividad).gerundio).toBe('Butchering the rabbit corpse');
		for (let i = 0; i < 500 && Actividades.enCurso(jugador); i++) {
			EventManager.avanzar({ pasosDeActividad: 20 });
		}

		expect(mensajes()).toContain('You butcher the rabbit corpse: a chunk of raw meat and a bone.');
	});

});
