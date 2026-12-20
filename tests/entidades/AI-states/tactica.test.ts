import Actor from '../../../src/entidades/Actor';
import { siguientePaso } from '../../../src/entidades/AI-states/MeleeCombatAI';
import { DISTANCIA_DE_RESPIRO, aliadosEnCombate, leConvieneRetroceder, tapaAUnAliado, tileParaRodear } from '../../../src/entidades/AI-states/tactica';
import EntidadFactory from '../../../src/entidades/EntidadFactory';
import { Efectos } from '../../../src/entidades/efectos/Efectos';
import { GASTO_POR_ATAQUE, estaAgitado, fijarStamina, gastarStamina, staminaDe } from '../../../src/entidades/stamina';
import { Stats } from '../../../src/entidades/stats/stats';
import Mapa from '../../../src/mapa/Mapa';
import { obtenerGlobal } from '../../../src/mapa/Posicion';
import { EventManager } from '../../../src/utils/event-manager/eventManager';
import { Eventos } from '../../../src/utils/eventos/Eventos';
import RNG from '../../../src/utils/RNG/RNG';
import { conTodoIluminado } from '../../luzDePrueba';
import { actorEn, distancia, dondeEsta, excavarArea, levantarPared, tile, turno } from './mapaDePrueba';

conTodoIluminado();

/** Rodear y turnarse (spec `specs/archivo/51-ia-tactica.md`, puntos 1 y 6). */

function enCombate<T extends Actor>(...actores: T[]): void {
	actores.forEach((actor) => {
		actor.aiComp.estadoActual = 'combat';
	});
}

/** Cuántas rondas de turnos hacen los actores, en ese orden. */
function rondas(cuantas: number, actores: Actor[]): void {
	for (let i = 0; i < cuantas; i++) actores.forEach((actor) => turno(actor));
}

let jugador: Actor;

beforeEach(() => {
	RNG.setSemilla('tactica');
	Mapa.reiniciar();
	EventManager.reiniciar();
	Eventos.reiniciar();
});

describe('tileParaRodear (IAR-1)', () => {

	beforeEach(() => {
		excavarArea(0, 0, 14, 10);
		jugador = actorEn('player', 7, 5);
	});

	test('sin aliados al lado | el tile libre al lado del enemigo más cercano por el camino', () => {
		const goblin = actorEn('goblin', 2, 5);

		const { x, y } = obtenerGlobal(tileParaRodear(goblin, jugador).posicion);
		expect(x).toBe(6);
		expect([4, 5, 6]).toContain(y);
	});

	test('con un aliado al oeste del enemigo | uno de los del otro lado, que no tiene aliados al lado', () => {
		const goblin = actorEn('goblin', 2, 5);
		enCombate(goblin, actorEn('goblin', 6, 5));

		expect(obtenerGlobal(tileParaRodear(goblin, jugador).posicion).x).toBe(8);
	});

	test('con los ocho tiles ocupados | null', () => {
		const goblin = actorEn('goblin', 2, 5);
		for (let x = 6; x <= 8; x++) {
			for (let y = 4; y <= 6; y++) {
				if (x !== 7 || y !== 5) actorEn('goblin', x, y);
			}
		}

		expect(tileParaRodear(goblin, jugador)).toBeNull();
	});

	test('con los tiles libres detrás de un aliado que tapa el pasillo | null: no llega', () => {
		Mapa.reiniciar();
		EventManager.reiniciar();
		excavarArea(0, 5, 8, 5);
		jugador = actorEn('player', 8, 5);
		const goblin = actorEn('goblin', 2, 5);
		actorEn('goblin', 5, 5);

		expect(tileParaRodear(goblin, jugador)).toBeNull();
	});

	test('un tile que quema | no lo elige', () => {
		Mapa.reiniciar();
		EventManager.reiniciar();
		excavarArea(0, 5, 8, 5);
		jugador = actorEn('player', 8, 5);
		const goblin = actorEn('goblin', 2, 5);
		tile(7, 5).feature = EntidadFactory.obtenerDefinicion('campfire');

		expect(tileParaRodear(goblin, jugador)).toBeNull();
	});

});

describe('perseguir rodeando (IAR-2)', () => {

	test('tres goblins en una sala abierta | terminan en tres tiles distintos alrededor del jugador, repartidos', () => {
		excavarArea(0, 0, 14, 10);
		jugador = actorEn('player', 7, 5);
		const goblins = [actorEn('goblin', 1, 4), actorEn('goblin', 1, 5), actorEn('goblin', 1, 6)];
		enCombate(...goblins);

		rondas(12, goblins);

		expect(goblins.map((goblin) => distancia(goblin, jugador))).toEqual([1, 1, 1]);
		expect(new Set(goblins.map((goblin) => JSON.stringify(dondeEsta(goblin)))).size).toBe(3);
		// No quedan los tres de un mismo lado.
		expect(goblins.some((goblin) => dondeEsta(goblin).x >= 7)).toBe(true);
	});

	test('los mismos tres en un pasillo de un tile de ancho | pelean de a uno y los otros esperan detrás', () => {
		excavarArea(0, 5, 10, 5);
		jugador = actorEn('player', 10, 5);
		const goblins = [actorEn('goblin', 4, 5), actorEn('goblin', 3, 5), actorEn('goblin', 2, 5)];
		enCombate(...goblins);

		rondas(12, goblins);

		expect(goblins.map((goblin) => dondeEsta(goblin).x)).toEqual([9, 8, 7]);
	});

	test('un goblin solo | da el mismo paso que por el camino más corto (IAR-3)', () => {
		excavarArea(0, 0, 14, 10);
		levantarPared(5, 0, 8);
		jugador = actorEn('player', 7, 5);
		const goblin = actorEn('goblin', 2, 4);
		enCombate(goblin);
		goblin.aiComp.ultimaPosicionVista = { ...jugador.posicion };

		for (let i = 0; i < 8 && distancia(goblin, jugador) > 1; i++) {
			const esperado = obtenerGlobal(siguientePaso(goblin, jugador.posicion).posicion);
			turno(goblin);
			expect(dondeEsta(goblin)).toEqual({ x: esperado.x, y: esperado.y });
		}
	});

	test('con un aliado tranquilo o uno de otra facción | no cuenta: el paso es el de siempre', () => {
		excavarArea(0, 0, 14, 10);
		jugador = actorEn('player', 7, 5);
		const goblin = actorEn('goblin', 2, 5);
		actorEn('goblin', 1, 1);
		enCombate(goblin, actorEn('zombie', 1, 9));

		expect(aliadosEnCombate(goblin)).toEqual([]);
	});

	test('el que no puede llegar | no tapa el único camino de un aliado que sí puede', () => {
		// Un oso al lado del jugador tapa el pasillo: la araña, detrás, no llega. El lobo nada, y puede dar la vuelta por el agua, pero
		// viene por una diagonal que sale en (5, 5): si la araña avanza hasta ahí, lo deja sin camino.
		excavarArea(0, 5, 10, 5);
		[[3, 7], [4, 6]].forEach(([x, y]) => excavarArea(x, y, x, y));
		[[7, 4], [8, 3], [9, 4]].forEach(([x, y]) => {
			tile(x, y).terreno = EntidadFactory.obtenerDefinicion('deep_water');
		});
		jugador = actorEn('player', 10, 5);
		const araña = actorEn('giant_spider', 4, 5);
		const lobo = actorEn('wolf', 3, 7);
		enCombate(araña, lobo, actorEn('bear', 8, 5));
		const paso = siguientePaso(araña, jugador.posicion);

		expect(tileParaRodear(araña, jugador)).toBeNull();
		expect(obtenerGlobal(paso.posicion)).toMatchObject({ x: 5, y: 5 });
		expect(tapaAUnAliado(araña, paso, jugador, [lobo])).toBe(true);
		expect(tapaAUnAliado(araña, paso, jugador, [])).toBe(false);
	});

});

describe('turnarse para recuperar el aliento (IAT-1)', () => {

	beforeEach(() => {
		excavarArea(0, 0, 14, 10);
		jugador = actorEn('player', 7, 5);
	});

	function agitar(actor: Actor): void {
		fijarStamina(actor, Stats.valor(actor, 'staminaMaxima') * 0.1);
	}

	test('dos goblins agitados | el que no pega retrocede', () => {
		const pega = actorEn('goblin', 6, 5);
		const espera = actorEn('goblin', 5, 5);
		enCombate(pega, espera);
		agitar(pega);
		agitar(espera);

		turno(espera);
		expect(distancia(espera, jugador)).toBe(DISTANCIA_DE_RESPIRO);
		turno(espera);
		expect(distancia(espera, jugador)).toBe(DISTANCIA_DE_RESPIRO);
		turno(pega);
		expect(distancia(pega, jugador)).toBe(1);
	});

	test('ya recuperado | vuelve a acercarse', () => {
		const pega = actorEn('goblin', 6, 5);
		const espera = actorEn('goblin', 4, 5);
		enCombate(pega, espera);
		agitar(espera);
		expect(leConvieneRetroceder(espera, jugador)).toBe(true);

		fijarStamina(espera, Infinity);
		expect(leConvieneRetroceder(espera, jugador)).toBe(false);
		turno(espera);
		expect(distancia(espera, jugador)).toBe(2);
	});

	test('agitado pero sin un aliado al lado del enemigo | sigue', () => {
		const goblin = actorEn('goblin', 4, 5);
		enCombate(goblin);
		agitar(goblin);

		turno(goblin);
		expect(distancia(goblin, jugador)).toBe(2);
	});

});

describe('los incansables (IAT-2)', () => {

	test.each(['zombie', 'skeleton'] as const)('%s | no gasta stamina ni se agita', (id) => {
		excavarArea(0, 0, 5, 5);
		const muerto = actorEn(id, 2, 2);
		const antes = staminaDe(muerto);

		for (let i = 0; i < 100; i++) gastarStamina(muerto, GASTO_POR_ATAQUE);

		expect(staminaDe(muerto)).toBe(antes);
		expect(estaAgitado(muerto)).toBe(false);
		expect(Efectos.activos(muerto)).toEqual([]);
	});

	test('un goblin | sí', () => {
		excavarArea(0, 0, 5, 5);
		const goblin = actorEn('goblin', 2, 2);

		for (let i = 0; i < 100; i++) gastarStamina(goblin, GASTO_POR_ATAQUE);

		expect(estaAgitado(goblin)).toBe(true);
	});

});
