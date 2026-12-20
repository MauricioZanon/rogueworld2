import {
	AccionPosible, IdAccion, accionPorDefecto, accionesPosibles, buscarAccion, ejecutarAccion
} from '../../../src/entidades/acciones/accionesPosibles';
import Actor from '../../../src/entidades/Actor';
import Entidad from '../../../src/entidades/Entidad';
import { CARGA_MAXIMA } from '../../../src/entidades/encumbrance';
import EntidadFactory from '../../../src/entidades/EntidadFactory';
import { Stats } from '../../../src/entidades/stats/stats';
import { Tipo } from '../../../src/entidades/Tipos';
import Mapa from '../../../src/mapa/Mapa';
import { obtenerGlobal, obtenerLocal } from '../../../src/mapa/Posicion';
import Tile from '../../../src/mapa/Tile';
import { EventManager } from '../../../src/utils/event-manager/eventManager';
import { Eventos } from '../../../src/utils/eventos/Eventos';
import { calcularFOV } from '../../../src/utils/FOV/FOV';
import RNG from '../../../src/utils/RNG/RNG';
import { conTodoIluminado } from '../../luzDePrueba';

conTodoIluminado();

/** En `z = 1` todo es pared salvo lo que se excava. */
function tile(x: number, y: number, z = 1): Tile {
	return Mapa.obtenerTile(obtenerLocal({ x, y, z }));
}

function excavarArea(x0: number, y0: number, x1: number, y1: number, z = 1): void {
	for (let x = x0; x <= x1; x++) {
		for (let y = y0; y <= y1; y++) {
			tile(x, y, z).terreno = EntidadFactory.obtenerDefinicion('dirt_floor');
			tile(x, y, z).actor = null;
		}
	}
}

function crearEn(id: 'goblin' | 'zombie', x: number, y: number): Actor {
	const actor = EntidadFactory.crearEntidad(id);
	tile(x, y).actor = actor;
	return actor;
}

/** Un actor de los aldeanos (neutrales con el jugador): no hay ninguno en los datos. */
function aldeanoEn(x: number, y: number): Entidad {
	const aldeano = new Entidad('aldeano_prueba', Tipo.ACTOR);
	aldeano.nombreComp = { nombre: 'villager' };
	aldeano.renderComp = { simbolo: 'v', colorSimbolo: '#fff' };
	aldeano.faccion = 'villagers';
	aldeano.statsComp = { base: { STR: 5, DEX: 5, INT: 5, CUN: 5, WIS: 5, CON: 2 }, salud: { actual: 10, regeneracion: 0 } };
	tile(x, y).actor = aldeano;
	return aldeano;
}

function ids(acciones: AccionPosible[]): IdAccion[] {
	return acciones.map((a) => a.id);
}

function accion(acciones: AccionPosible[], id: IdAccion): AccionPosible | undefined {
	return acciones.find((a) => a.id === id);
}

let jugador: Actor;

beforeEach(() => {
	RNG.setSemilla('acciones posibles');
	Mapa.reiniciar();
	EventManager.reiniciar();
	Eventos.reiniciar();
	// Una habitación de 0..10 × 0..6; el jugador en (2, 3).
	excavarArea(0, 0, 10, 6);
	jugador = EntidadFactory.crearEntidad('player');
	tile(2, 3).actor = jugador;
	calcularFOV(jugador);
});

/** Recalcula lo que ve el jugador (después de cambiar el mapa) y devuelve las acciones en el tile. */
function accionesEn(x: number, y: number): AccionPosible[] {
	calcularFOV(jugador);
	return accionesPosibles(jugador, tile(x, y));
}

describe('atacar (ACC-4, ACC-6)', () => {

	test('un goblin adyacente | atacar es la acción por defecto, y ejecutarla le quita salud', () => {
		const goblin = crearEn('goblin', 3, 3);

		const acciones = accionesEn(3, 3);

		expect(accionPorDefecto(acciones)?.id).toBe('atacar');
		expect(accion(acciones, 'atacar').texto).toMatch(/goblin/);
		expect(ejecutarAccion(jugador, tile(3, 3), 'atacar')).toBe(true);
		expect(goblin.statsComp.salud.actual).toBeLessThan(Stats.valor(goblin, 'saludMaxima'));
	});

	test('un neutral adyacente | atacar con aviso (REP-5 de `specs/archivo/32-aldeas-npc-y-comercio.md`), y no hay acción por defecto', () => {
		aldeanoEn(3, 3);

		const acciones = accionesEn(3, 3);

		expect(accion(acciones, 'atacar').motivo).toBeUndefined();
		expect(accion(acciones, 'atacar').aviso).toBe('The villagers will turn hostile.');
		expect(accionPorDefecto(acciones)).toBeNull();
	});

	test('un goblin a 4 tiles, visible | atacar bloqueada por la distancia, y por defecto camina', () => {
		crearEn('goblin', 6, 3);

		const acciones = accionesEn(6, 3);

		expect(accion(acciones, 'atacar').motivo).toBe('It\'s too far away.');
		expect(accionPorDefecto(acciones)?.id).toBe('caminar');
	});

	test('un goblin en un tile que el jugador no ve | ninguna acción lo menciona (ACC-2)', () => {
		// Un pasillo detrás de una pared: el jugador lo recuerda (lo excavamos y lo marcamos), pero no lo ve.
		excavarArea(12, 3, 14, 3);
		crearEn('goblin', 13, 3);
		calcularFOV(jugador);
		jugador.visionComp.memoria.set(tile(13, 3), '.');

		const acciones = accionesPosibles(jugador, tile(13, 3));

		expect(ids(acciones)).not.toContain('atacar');
		acciones.forEach((a) => expect(`${ a.texto } ${ a.motivo ?? '' }`).not.toMatch(/goblin/));
	});

});

describe('puertas (ACC-4, ACC-6)', () => {

	test('una puerta cerrada adyacente | abrir por defecto, y ejecutarla la abre', () => {
		tile(3, 3).terreno = EntidadFactory.obtenerDefinicion('closed_door');

		const acciones = accionesEn(3, 3);

		expect(accionPorDefecto(acciones)?.id).toBe('abrir');
		expect(ejecutarAccion(jugador, tile(3, 3), 'abrir')).toBe(true);
		expect(tile(3, 3).terreno.id).toBe('open_door');
	});

	test('un actor sin ABRE_PUERTAS | abrir bloqueada', () => {
		const zombi = crearEn('zombie', 5, 5);
		calcularFOV(zombi);
		tile(5, 4).terreno = EntidadFactory.obtenerDefinicion('closed_door');
		calcularFOV(zombi);

		const acciones = accionesPosibles(zombi, tile(5, 4));

		expect(accion(acciones, 'abrir').motivo).toBe('You can\'t open doors.');
		expect(accion(acciones, 'caminar').motivo).toBe('You can\'t get through.');
		expect(accionPorDefecto(acciones)).toBeNull();
	});

	test('una puerta abierta adyacente con un item | cerrar bloqueada', () => {
		tile(3, 3).terreno = EntidadFactory.obtenerDefinicion('open_door');
		tile(3, 3).agregarItem(EntidadFactory.crearItem('bone'));

		const acciones = accionesEn(3, 3);

		expect(accion(acciones, 'cerrar').motivo).toBe('There are things in the doorway.');
		expect(accionPorDefecto(acciones)?.id).toBe('caminar');
	});

	test('una puerta abierta adyacente vacía | cerrar disponible, y ejecutarla la cierra', () => {
		tile(3, 3).terreno = EntidadFactory.obtenerDefinicion('open_door');

		const acciones = accionesEn(3, 3);

		expect(accion(acciones, 'cerrar').motivo).toBeUndefined();
		expect(ejecutarAccion(jugador, tile(3, 3), 'cerrar')).toBe(true);
		expect(tile(3, 3).terreno.id).toBe('closed_door');
	});

	test('una puerta cerrada lejos | abrir bloqueada por la distancia', () => {
		tile(6, 3).terreno = EntidadFactory.obtenerDefinicion('closed_door');

		expect(accion(accionesEn(6, 3), 'abrir').motivo).toBe('It\'s too far away.');
	});

});

describe('el tile del jugador (ACC-3)', () => {

	test('con dos items | recoger el de arriba, por defecto', () => {
		tile(2, 3).agregarItem(EntidadFactory.crearItem('bone'));
		const daga = EntidadFactory.crearItem('rusty_dagger');
		tile(2, 3).agregarItem(daga);

		const acciones = accionesEn(2, 3);

		expect(accionPorDefecto(acciones)?.id).toBe('recoger');
		expect(accion(acciones, 'recoger').texto).toMatch(daga.nombreComp.nombre);
		expect(ejecutarAccion(jugador, tile(2, 3), 'recoger')).toBe(true);
		expect(jugador.inventarioComp.items).toContain(daga);
	});

	test('un item que pesa demasiado | recoger bloqueada, sin decir el peso (CRG-2)', () => {
		const espada = EntidadFactory.crearItem('short_sword');
		while (jugador.inventarioComp.items.reduce((t, i) => t + i.peso, 0) + espada.peso <= CARGA_MAXIMA * Stats.valor(jugador, 'pesoMaximo')) {
			jugador.inventarioComp.items.push(EntidadFactory.crearItem('short_sword'));
		}
		tile(2, 3).agregarItem(espada);

		const recoger = accion(accionesEn(2, 3), 'recoger');

		expect(recoger.motivo).toBe('You can\'t carry the short sword.');
	});

	test('con -2 de STR | usa el peso máximo efectivo, 24 kg (DER-5): puede hasta 48', () => {
		Stats.agregarModificador(jugador, { fuente: 'prueba', nombre: 'prueba', stat: 'STR', tipo: 'suma', valor: -2 });
		jugador.inventarioComp.items.length = 0;
		for (let i = 0; i < 15; i++) {
			jugador.inventarioComp.items.push(EntidadFactory.crearItem('wooden_shield'));
		}
		tile(2, 3).agregarItem(EntidadFactory.crearItem('wooden_shield'));
		expect(accion(accionesEn(2, 3), 'recoger').motivo).toBeUndefined();

		jugador.inventarioComp.items.push(EntidadFactory.crearItem('wooden_shield'));

		expect(accion(accionesEn(2, 3), 'recoger').motivo).toBe('You can\'t carry the wooden shield.');
	});

	test('una escalera de bajada | bajar disponible y por defecto; no hay subir', () => {
		tile(2, 3).feature = EntidadFactory.obtenerDefinicion('downstairs');
		excavarArea(1, 2, 3, 4, 2);

		const acciones = accionesEn(2, 3);

		expect(accionPorDefecto(acciones)?.id).toBe('bajar');
		expect(ids(acciones)).not.toContain('subir');
	});

	test('una escalera de bajada con el otro lado bloqueado | bajar bloqueada', () => {
		tile(2, 3).feature = EntidadFactory.obtenerDefinicion('downstairs');
		// En z = 2 todo es pared.

		expect(accion(accionesEn(2, 3), 'bajar').motivo).toBe('The other side is blocked.');
	});

	test('vacío | esperar por defecto, sin recoger, subir ni bajar', () => {
		const acciones = accionesEn(2, 3);

		expect(accionPorDefecto(acciones)?.id).toBe('esperar');
		expect(ids(acciones)).not.toEqual(expect.arrayContaining(['recoger']));
		expect(ids(acciones)).not.toContain('subir');
		expect(ids(acciones)).not.toContain('bajar');
	});

	test('items en otro tile | recoger bloqueada: hay que estar encima', () => {
		tile(5, 3).agregarItem(EntidadFactory.crearItem('bone'));

		expect(accion(accionesEn(5, 3), 'recoger').motivo).toBe('You have to stand on it.');
	});

});

describe('caminar (ACC-4, ACC-5)', () => {

	test('una pared adyacente | caminar bloqueada, sin acción por defecto', () => {
		tile(2, 2).terreno = EntidadFactory.obtenerDefinicion('dirt_wall');

		const acciones = accionesEn(2, 2);

		expect(accion(acciones, 'caminar').motivo).toBe('You can\'t get through.');
		expect(accionPorDefecto(acciones)).toBeNull();
	});

	test('un tile lejano conocido | ejecutarla asigna el camino hasta ahí', () => {
		const acciones = accionesEn(8, 5);

		expect(accionPorDefecto(acciones)?.id).toBe('caminar');
		expect(ejecutarAccion(jugador, tile(8, 5), 'caminar')).toBe(true);
		const camino = jugador.movimientoComp.path;
		expect(camino[camino.length - 1]).toBe(tile(8, 5));
	});

	test('un tile recordado sin camino conocido | caminar bloqueada', () => {
		excavarArea(20, 20, 22, 22);
		jugador.visionComp.memoria.set(tile(21, 21), '.');

		const caminar = accion(accionesPosibles(jugador, tile(21, 21)), 'caminar');

		expect(caminar.motivo).toBe('You don\'t know a way there.');
		expect(ejecutarAccion(jugador, tile(21, 21), 'caminar')).toBe(false);
	});

	test('un tile que nunca vio | caminar bloqueada; mirar disponible', () => {
		excavarArea(20, 20, 22, 22);

		const acciones = accionesPosibles(jugador, tile(21, 21));

		expect(accion(acciones, 'caminar').motivo).toBe('You don\'t know what\'s there.');
		expect(accion(acciones, 'mirar').motivo).toBeUndefined();
	});

});

describe('mirar y la acción por defecto (ACC-7)', () => {

	test.each([[2, 3], [3, 3], [8, 5], [2, 2]])('mirar en (%i, %i) | siempre aparece y nunca es la acción por defecto', (x, y) => {
		const acciones = accionesEn(x, y);

		expect(accion(acciones, 'mirar')).toBeDefined();
		expect(accionPorDefecto(acciones)?.id).not.toBe('mirar');
	});

	test('ejecutar mirar | no hace nada en la lógica', () => {
		expect(ejecutarAccion(jugador, tile(3, 3), 'mirar')).toBe(false);
	});

});

describe('buscarAccion (ACC-8)', () => {

	test('una acción que el tile no tiene | bloqueada con un motivo que dice que no hay', () => {
		expect(buscarAccion(jugador, tile(2, 3), 'recoger').motivo).toBe('There\'s nothing to pick up here.');
		expect(buscarAccion(jugador, tile(2, 3), 'subir').motivo).toBe('There are no stairs going up here.');
		expect(buscarAccion(jugador, tile(2, 3), 'bajar').motivo).toBe('There are no stairs going down here.');
	});

	test('una acción que el tile tiene | la misma que en accionesPosibles', () => {
		crearEn('goblin', 3, 3);
		calcularFOV(jugador);

		expect(buscarAccion(jugador, tile(3, 3), 'atacar')).toEqual(accion(accionesPosibles(jugador, tile(3, 3)), 'atacar'));
	});

	test('ejecutar una acción que el tile no tiene | no hace nada', () => {
		const posicion = obtenerGlobal(jugador.posicion);

		expect(ejecutarAccion(jugador, tile(2, 3), 'subir')).toBe(false);
		expect(obtenerGlobal(jugador.posicion)).toEqual(posicion);
	});

});
