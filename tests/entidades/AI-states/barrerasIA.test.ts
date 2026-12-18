import { buscarAccion, ejecutarAccion } from '../../../src/entidades/acciones/accionesPosibles';
import { comoAtravesar } from '../../../src/entidades/acciones/puertas';
import Actor from '../../../src/entidades/Actor';
import EntidadFactory from '../../../src/entidades/EntidadFactory';
import { agregarAlInventario } from '../../../src/entidades/inventario';
import Mapa from '../../../src/mapa/Mapa';
import { IdEntidad } from '../../../src/types/types';
import { EventManager } from '../../../src/utils/event-manager/eventManager';
import { Eventos } from '../../../src/utils/eventos/Eventos';
import { calcularFOV } from '../../../src/utils/FOV/FOV';
import RNG from '../../../src/utils/RNG/RNG';
import { Tiempo } from '../../../src/utils/tiempo/Tiempo';
import { conTodoIluminado } from '../../luzDePrueba';
import { actorEn, dondeEsta, excavarArea, levantarPared, local, tile, turno } from './mapaDePrueba';

conTodoIluminado();

/**
 * La IA y el camino del clic a través de las puertas (spec `specs/archivo/20-cerraduras-y-barreras.md`, punto 6). Dos salas en `z = 1`,
 * de 0 a 10 × 0 a 6, separadas por una pared en `x = 5` con una puerta en (5, 2).
 */

const PUERTA = { x: 5, y: 2 };

function ponerPuerta(terreno: IdEntidad): void {
	tile(PUERTA.x, PUERTA.y).terreno = EntidadFactory.obtenerDefinicion(terreno);
}

/** Persigue al jugador sabiendo dónde está (sin verlo: la puerta es opaca). */
function persiguiendo<T extends Actor>(actor: T): T {
	actor.aiComp.estadoActual = 'combat';
	actor.aiComp.ultimaPosicionVista = { ...jugador.posicion };
	return actor;
}

/** Hace actuar al actor hasta que pasa del otro lado de la pared (o se agotan los turnos); devuelve si pasó. */
function pasa(actor: Actor, haciaElEste: boolean, turnos: number): boolean {
	for (let i = 0; i < turnos; i++) {
		turno(actor);
		const { x } = dondeEsta(actor);
		if (haciaElEste ? x > PUERTA.x : x < PUERTA.x) return true;
	}
	return false;
}

let jugador: Actor;

beforeEach(() => {
	RNG.setSemilla('barreras-ia');
	Mapa.reiniciar();
	Tiempo.reiniciar();
	Eventos.reiniciar();
	EventManager.reiniciar();
	excavarArea(0, 0, 10, 6);
	levantarPared(PUERTA.x, 0, 6);
});

function jugadorEn(x: number, y: number): Actor {
	jugador = actorEn('player', x, y);
	jugador.inventarioComp.items.length = 0;
	calcularFOV(jugador);
	return jugador;
}

describe('comoAtravesar (IAB-1)', () => {

	test('cada actor pasa por cada puerta a su manera', () => {
		jugadorEn(8, 2);
		const goblin = actorEn('goblin', 4, 2);
		const zombi = actorEn('zombie', 4, 3);
		const puerta = tile(PUERTA.x, PUERTA.y);

		ponerPuerta('closed_door');
		expect(comoAtravesar(goblin, puerta)).toBe('abrir');
		expect(comoAtravesar(zombi, puerta)).toBe('romper');

		ponerPuerta('locked_mausoleum_door');
		expect(comoAtravesar(goblin, puerta)).toBeNull();
		agregarAlInventario(goblin, EntidadFactory.crearItem('mausoleum_key'));
		expect(comoAtravesar(goblin, puerta)).toBe('abrirConLlave');

		ponerPuerta('barred_door_west');
		expect(comoAtravesar(goblin, puerta)).toBe('destrabar');
		expect(comoAtravesar(jugador, puerta)).toBeNull();
		expect(comoAtravesar(jugador, puerta, local(4, 1))).toBe('destrabar');

		ponerPuerta('portcullis');
		expect(comoAtravesar(zombi, puerta)).toBeNull();
	});

});

describe('la persecución (IAB-2 a IAB-4)', () => {

	test('un goblin con la llave persigue al jugador a través de la puerta del mausoleo; sin la llave, no', () => {
		ponerPuerta('locked_mausoleum_door');
		jugadorEn(8, 2);
		const sinLlave = persiguiendo(actorEn('goblin', 2, 2));

		expect(pasa(sinLlave, true, 15)).toBe(false);
		expect(tile(PUERTA.x, PUERTA.y).terreno.id).toBe('locked_mausoleum_door');

		agregarAlInventario(sinLlave, EntidadFactory.crearItem('mausoleum_key'));
		persiguiendo(sinLlave);

		expect(pasa(sinLlave, true, 15)).toBe(true);
		expect(tile(PUERTA.x, PUERTA.y).terreno.id).toBe('open_mausoleum_door');
	});

	test('un zombi golpea la puerta cerrada hasta romperla', () => {
		ponerPuerta('closed_door');
		jugadorEn(8, 2);
		const zombi = persiguiendo(actorEn('zombie', 2, 2));

		expect(pasa(zombi, true, 500)).toBe(true);
		expect(tile(PUERTA.x, PUERTA.y).terreno.id).toBe('broken_door');
	});

	test('con un camino de pocos pasos alrededor, el zombi lo prefiere y no toca la puerta', () => {
		ponerPuerta('closed_door');
		excavarArea(PUERTA.x, 5, PUERTA.x, 5);
		jugadorEn(8, 2);
		const zombi = persiguiendo(actorEn('zombie', 2, 2));

		expect(pasa(zombi, true, 15)).toBe(true);
		expect(tile(PUERTA.x, PUERTA.y).terreno.id).toBe('closed_door');
	});

	test('un goblin del lado de la tranca la destraba para pasar; del otro lado, no', () => {
		ponerPuerta('barred_door_west');
		jugadorEn(8, 2);
		const goblin = persiguiendo(actorEn('goblin', 2, 2));

		expect(pasa(goblin, true, 15)).toBe(true);
		expect(tile(PUERTA.x, PUERTA.y).terreno.id).toBe('open_door');
	});

	test('del otro lado de la tranca, el goblin no pasa', () => {
		ponerPuerta('barred_door_east');
		jugadorEn(8, 2);
		const goblin = persiguiendo(actorEn('goblin', 2, 2));

		expect(pasa(goblin, true, 15)).toBe(false);
		expect(tile(PUERTA.x, PUERTA.y).terreno.id).toBe('barred_door_east');
	});

});

describe('el camino del clic (IAB-4)', () => {

	/** El jugador recuerda las dos salas (la puerta es opaca: no ve la de al lado). */
	function recordarTodo(): void {
		for (let x = 0; x <= 10; x++) {
			for (let y = 0; y <= 6; y++) jugador.visionComp.memoria.set(tile(x, y), '.');
		}
	}

	function caminarHasta(x: number, y: number, turnos = 30): void {
		EventManager.avanzar();
		expect(ejecutarAccion(jugador, tile(x, y), 'caminar')).toBe(true);
		for (let i = 0; i < turnos && jugador.movimientoComp.path?.length; i++) EventManager.avanzar();
	}

	test('a través de una puerta trabada de su lado: la destraba, la abre y pasa', () => {
		ponerPuerta('barred_door_east');
		jugadorEn(8, 2);
		recordarTodo();

		expect(buscarAccion(jugador, tile(2, 2), 'caminar').motivo).toBeUndefined();
		caminarHasta(2, 2);

		expect(dondeEsta(jugador)).toEqual({ x: 2, y: 2 });
		expect(tile(PUERTA.x, PUERTA.y).terreno.id).toBe('open_door');
	});

	test('trabada del otro lado, no hay camino', () => {
		ponerPuerta('barred_door_west');
		jugadorEn(8, 2);
		recordarTodo();

		expect(buscarAccion(jugador, tile(2, 2), 'caminar').motivo).toBe('You don\'t know a way there.');
	});

	test('con la llave del mausoleo pasa; sin ella, no hay camino, y nunca rompe una puerta', () => {
		ponerPuerta('locked_mausoleum_door');
		jugadorEn(8, 2);
		recordarTodo();

		expect(buscarAccion(jugador, tile(2, 2), 'caminar').motivo).toBe('You don\'t know a way there.');

		agregarAlInventario(jugador, EntidadFactory.crearItem('mausoleum_key'));
		caminarHasta(2, 2);

		expect(dondeEsta(jugador)).toEqual({ x: 2, y: 2 });
		expect(tile(PUERTA.x, PUERTA.y).terreno.id).toBe('open_mausoleum_door');
	});

});
