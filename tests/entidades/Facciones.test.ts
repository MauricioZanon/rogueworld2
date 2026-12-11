import PlayerAI from '../../src/entidades/AI-states/PlayerAI';
import Acciones from '../../src/entidades/acciones/Acciones';
import Entidad from '../../src/entidades/Entidad';
import EntidadFactory from '../../src/entidades/EntidadFactory';
import { Facciones, sonEnemigos } from '../../src/entidades/Facciones';
import { Tipo } from '../../src/entidades/Tipos';
import { ESTE } from '../../src/mapa/Direcciones';
import Mapa from '../../src/mapa/Mapa';
import { obtenerGlobal, obtenerLocal } from '../../src/mapa/Posicion';
import Tile from '../../src/mapa/Tile';
import { EventManager } from '../../src/utils/event-manager/eventManager';
import { calcularFOV, hayLineaDeVision, puedeVer } from '../../src/utils/FOV/FOV';
import RNG from '../../src/utils/RNG/RNG';
import { Stats } from '../../src/entidades/stats/stats';
import { conTodoIluminado } from '../luzDePrueba';

conTodoIluminado();

/** En `z = 1` todo es pared salvo lo que se excava. */
function tile(x: number, y: number): Tile {
	return Mapa.obtenerTile(obtenerLocal({ x, y, z: 1 }));
}

function excavarArea(x0: number, y0: number, x1: number, y1: number): void {
	for (let x = x0; x <= x1; x++) {
		for (let y = y0; y <= y1; y++) {
			tile(x, y).terreno = EntidadFactory.obtenerDefinicion('piso_tierra');
			tile(x, y).actor = null;
		}
	}
}

function crearEn(id: 'goblin' | 'zombi' | 'esqueleto' | 'jugador', x: number, y: number): Entidad {
	const actor = EntidadFactory.crearEntidad(id);
	tile(x, y).actor = actor;
	return actor;
}

/** Un aldeano de prueba: todavía no hay aldeanos en los datos, pero sí su facción. */
function aldeanoEn(x: number, y: number): Entidad {
	const aldeano = new Entidad('aldeano_prueba', Tipo.ACTOR);
	aldeano.nombreComp = { nombre: 'villager' };
	aldeano.renderComp = { simbolo: 'v', colorSimbolo: '#fff' };
	aldeano.faccion = 'aldeanos';
	aldeano.statsComp = { base: { STR: 5, DEX: 5, INT: 5, CUN: 5, WIS: 5, CON: 2 }, salud: { actual: 10, regeneracion: 0 } };
	tile(x, y).actor = aldeano;
	return aldeano;
}

function x(entidad: Entidad): number {
	return obtenerGlobal(entidad.posicion).x;
}

/** Un turno con el estado actual, como lo hace el `EventManager`. */
function turno(actor: Entidad): boolean {
	const { estadoActual, estados } = actor.aiComp;
	return estados[estadoActual].actuar(actor);
}

beforeEach(() => {
	RNG.setSemilla('facciones');
	Mapa.reiniciar();
	EventManager.reiniciar();
	excavarArea(0, 0, 20, 6);
});

describe('las relaciones entre facciones (FACC-3, FACC-8)', () => {

	test('los actores de los datos tienen su facción', () => {
		expect(EntidadFactory.crearEntidad('jugador').faccion).toBe('jugador');
		expect(EntidadFactory.crearEntidad('goblin').faccion).toBe('goblins');
		expect(EntidadFactory.crearEntidad('zombi').faccion).toBe('no_muertos');
		expect(EntidadFactory.crearEntidad('esqueleto').faccion).toBe('no_muertos');
	});

	test.each([
		['goblins', 'jugador', 'hostil'],
		['goblins', 'no_muertos', 'hostil'],
		['goblins', 'goblins', 'aliado'],
		['no_muertos', 'no_muertos', 'aliado'],
		['aldeanos', 'jugador', 'neutral'],
		// Los aldeanos no tienen nada contra los no muertos, pero los no muertos son hostiles con todos.
		['aldeanos', 'no_muertos', 'hostil'],
		['no_muertos', 'aldeanos', 'hostil'],
		// Sin facción: la actitud por defecto de la otra.
		[undefined, 'no_muertos', 'hostil'],
		[undefined, 'aldeanos', 'neutral'],
		[undefined, undefined, 'neutral'],
	])('relacion(%s, %s) | %s', (a, b, esperada) => {
		expect(Facciones.relacion(a, b)).toBe(esperada);
	});

	test('sonEnemigos | un actor no es enemigo de sí mismo', () => {
		const goblin = EntidadFactory.crearEntidad('goblin');
		const zombi = EntidadFactory.crearEntidad('zombi');

		expect(sonEnemigos(goblin, zombi)).toBe(true);
		expect(sonEnemigos(goblin, EntidadFactory.crearEntidad('goblin'))).toBe(false);
		expect(sonEnemigos(goblin, goblin)).toBe(false);
	});

});

describe('bump contra otro actor (FACC-4)', () => {

	test('un goblin contra otro goblin | no lo ataca y no consume el turno', () => {
		const goblin = crearEn('goblin', 2, 3);
		const otro = crearEn('goblin', 3, 3);

		expect(Acciones.bump(goblin, ESTE)).toBe(false);

		expect(otro.statsComp.salud.actual).toBe(Stats.valor(otro, 'saludMaxima'));
	});

	test('un goblin contra un zombi | lo ataca', () => {
		const goblin = crearEn('goblin', 2, 3);
		const zombi = crearEn('zombi', 3, 3);

		expect(Acciones.bump(goblin, ESTE)).toBe(true);

		expect(zombi.statsComp.salud.actual).toBeLessThan(Stats.valor(zombi, 'saludMaxima'));
	});

	test('el jugador contra un aldeano | no lo ataca y no consume el turno', () => {
		const jugador = crearEn('jugador', 2, 3);
		const aldeano = aldeanoEn(3, 3);

		expect(Acciones.bump(jugador, ESTE)).toBe(false);

		expect(aldeano.statsComp.salud.actual).toBe(10);
	});

});

describe('ver a otros actores (FACC-5)', () => {

	test('dos NPC en una sala abierta, dentro del rango | se ven', () => {
		const goblin = crearEn('goblin', 2, 3);
		const zombi = crearEn('zombi', 7, 3);

		expect(puedeVer(goblin, zombi)).toBe(true);
		expect(hayLineaDeVision(goblin.posicion, zombi.posicion)).toBe(true);
	});

	test('dos NPC con una pared en el medio | no se ven', () => {
		const goblin = crearEn('goblin', 2, 3);
		const zombi = crearEn('zombi', 7, 3);
		for (let y = 0; y <= 6; y++) tile(5, y).terreno = EntidadFactory.obtenerDefinicion('pared_piedra');

		expect(puedeVer(goblin, zombi)).toBe(false);
		expect(puedeVer(zombi, goblin)).toBe(false);
	});

	test('fuera del rango del observador | no lo ve, aunque el otro sí lo vea', () => {
		// Goblin: rango 9; zombi: rango 6.
		const goblin = crearEn('goblin', 2, 3);
		const zombi = crearEn('zombi', 10, 3);

		expect(puedeVer(goblin, zombi)).toBe(true);
		expect(puedeVer(zombi, goblin)).toBe(false);
	});

	test('al jugador lo sigue viendo con el campo visual del jugador', () => {
		const jugador = crearEn('jugador', 2, 3);
		const goblin = crearEn('goblin', 7, 3);
		calcularFOV(jugador);

		expect(puedeVer(goblin, jugador)).toBe(true);

		jugador.visionComp.campoVisual = new Set();

		expect(puedeVer(goblin, jugador)).toBe(false);
	});

});

describe('la IA pelea con otras facciones (FACC-5, FACC-6)', () => {

	test('un goblin ve a un zombi, sin el jugador | pasa a combate y se acerca', () => {
		const goblin = crearEn('goblin', 2, 3);
		crearEn('zombi', 7, 3);

		expect(turno(goblin)).toBe(true);

		expect(goblin.aiComp.estadoActual).toBe('combat');
		expect(x(goblin)).toBe(3);
	});

	test('adyacentes | el goblin ataca al zombi', () => {
		const goblin = crearEn('goblin', 2, 3);
		const zombi = crearEn('zombi', 3, 3);
		goblin.aiComp.estadoActual = 'combat';

		turno(goblin);

		expect(zombi.statsComp.salud.actual).toBeLessThan(Stats.valor(zombi, 'saludMaxima'));
	});

	test('un esqueleto quieto ve a un goblin | pasa a combate', () => {
		const esqueleto = crearEn('esqueleto', 2, 3);
		crearEn('goblin', 6, 3);

		turno(esqueleto);

		expect(esqueleto.aiComp.estadoActual).toBe('combat');
	});

	test('un zombi a 2 tiles y el jugador a 5 | el goblin persigue al zombi, el más cercano', () => {
		const jugador = crearEn('jugador', 12, 3);
		const goblin = crearEn('goblin', 7, 3);
		crearEn('zombi', 5, 3);
		calcularFOV(jugador);
		goblin.aiComp.estadoActual = 'combat';

		turno(goblin);

		expect(x(goblin)).toBe(6);
		expect(goblin.aiComp.ultimaPosicionVista).toEqual(tile(5, 3).posicion);
	});

	test('un goblin con el camino al zombi bloqueado por otro goblin | espera, no ataca a su aliado', () => {
		// Un pasillo de un tile de ancho: el otro goblin tapa el paso.
		excavarArea(0, 10, 10, 10);
		const goblin = crearEn('goblin', 1, 10);
		const aliado = crearEn('goblin', 2, 10);
		crearEn('zombi', 5, 10);
		goblin.aiComp.estadoActual = 'combat';

		expect(turno(goblin)).toBe(true);

		expect(x(goblin)).toBe(1);
		expect(aliado.statsComp.salud.actual).toBe(Stats.valor(aliado, 'saludMaxima'));
	});

	test('un goblin con el camino al jugador bloqueado por un zombi | ataca al zombi', () => {
		excavarArea(0, 10, 10, 10);
		const jugador = crearEn('jugador', 6, 10);
		const goblin = crearEn('goblin', 1, 10);
		const zombi = crearEn('zombi', 2, 10);
		calcularFOV(jugador);
		goblin.aiComp.estadoActual = 'combat';
		goblin.aiComp.ultimaPosicionVista = { ...jugador.posicion };
		// El zombi no ve al goblin: que el goblin lo vea depende solo de su rango y la línea de visión.

		turno(goblin);

		expect(zombi.statsComp.salud.actual).toBeLessThan(Stats.valor(zombi, 'saludMaxima'));
	});

	test('dos goblins que se ven | no pasan a combate', () => {
		const goblin = crearEn('goblin', 2, 3);
		crearEn('goblin', 5, 3);

		turno(goblin);

		expect(goblin.aiComp.estadoActual).toBe('idle');
	});

});

describe('el camino del jugador (FACC-7)', () => {

	test('aparece un aldeano a la vista | no interrumpe el camino', () => {
		const jugador = crearEn('jugador', 2, 3);
		calcularFOV(jugador);
		jugador.movimientoComp.path = [tile(3, 3), tile(4, 3), tile(5, 3)];
		const playerAI = new PlayerAI();
		playerAI.actuar(jugador);

		aldeanoEn(10, 3);
		calcularFOV(jugador);

		expect(playerAI.actuar(jugador)).toBe(true);
		expect(x(jugador)).toBe(4);
	});

	test('aparece un goblin a la vista | interrumpe el camino', () => {
		const jugador = crearEn('jugador', 2, 3);
		calcularFOV(jugador);
		jugador.movimientoComp.path = [tile(3, 3), tile(4, 3), tile(5, 3)];
		const playerAI = new PlayerAI();
		playerAI.actuar(jugador);

		crearEn('goblin', 10, 3);
		calcularFOV(jugador);

		expect(playerAI.actuar(jugador)).toBe(false);
		expect(x(jugador)).toBe(3);
	});

});
