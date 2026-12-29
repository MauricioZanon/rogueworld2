import Acciones from '../../../src/entidades/acciones/Acciones';
import Actor from '../../../src/entidades/Actor';
import { necesitaCura } from '../../../src/entidades/AI-states/consumibles';
import { chanceDeAcertar } from '../../../src/entidades/combate';
import { curarDelTodo } from '../../../src/entidades/debug/jugador';
import { Efectos } from '../../../src/entidades/efectos/Efectos';
import { CARGA_MAXIMA } from '../../../src/entidades/encumbrance';
import EntidadFactory from '../../../src/entidades/EntidadFactory';
import { motivoParaNoQuitar, ponerEquipo, sacarEquipo } from '../../../src/entidades/equipo';
import { agregarAlInventario, cantidadQuePuedeCargar, nivelDeEncumbrance, pesoCargado, puedeCargar } from '../../../src/entidades/inventario';
import { regenerar } from '../../../src/entidades/regeneracion';
import { entregar } from '../../../src/entidades/recoleccion';
import { deserializar, serializar } from '../../../src/entidades/serializacion';
import { estaAgitado, estaExhausto, fijarStamina, gastarStamina, multiplicadorDeGasto, staminaDe } from '../../../src/entidades/stamina';
import { Stats } from '../../../src/entidades/stats/stats';
import Mapa from '../../../src/mapa/Mapa';
import { IdEntidad } from '../../../src/types/types';
import { EventManager } from '../../../src/utils/event-manager/eventManager';
import { Eventos } from '../../../src/utils/eventos/Eventos';
import { usarLuzNatural } from '../../../src/utils/FOV/luz';
import RNG from '../../../src/utils/RNG/RNG';
import { dadosFijos } from '../../dadosFijos';
import { actorEn, excavarArea, tile } from '../AI-states/mapaDePrueba';

/** La velocidad por especie, la stamina, el estorbo y el encumbrance (spec `specs/archivo/49-stamina-encumbrance-y-velocidad.md`, puntos 1 a 4). */

let jugador: Actor;

function crear(id: string, cantidad?: number): ReturnType<typeof EntidadFactory.crearItem> {
	return EntidadFactory.crearItem(id as IdEntidad, cantidad);
}

function velocidad(id: IdEntidad): number {
	return Stats.valor(EntidadFactory.crearEntidad(id), 'velocidad');
}

/** El jugador carga justo esos kg, en piedras de medio kg. */
function cargar(kg: number): void {
	jugador.inventarioComp.items = [];
	jugador.inventarioComp.equipo = {};
	agregarAlInventario(jugador, crear('stone', kg * 2));
	expect(pesoCargado(jugador)).toBeCloseTo(kg);
}

/** Un ataque del jugador al goblin de al lado, que no muere; con `acierto` 0 acierta y con 99 falla. */
function atacar(acierto = 0): void {
	const goblin = tile(5, 4).actor ?? actorEn('goblin', 5, 4);
	goblin.statsComp.salud.actual = 1000;
	expect(Acciones.atacar(jugador, tile(5, 4), dadosFijos({ acierto, tirada: 1 }))).toBe(true);
}

beforeEach(() => {
	RNG.setSemilla('stamina');
	Mapa.reiniciar();
	Eventos.reiniciar();
	EventManager.reiniciar();
	usarLuzNatural(() => 1);
	excavarArea(0, 0, 20, 8);
	jugador = actorEn('player', 4, 4);
	jugador.inventarioComp.items = [];
	jugador.inventarioComp.equipo = {};
});

afterEach(() => {
	usarLuzNatural(null);
});

describe('la velocidad por especie (VEL-1)', () => {

	test.each<[string, number]>([
		['rabbit', 200], ['deer', 200], ['horse', 180], ['wolf', 160], ['boar', 150], ['fish', 150], ['bear', 100], ['mule', 130],
		['player', 100], ['goblin', 100], ['villager', 100], ['skeleton', 90], ['zombie', 70],
	])('%s | %i', (id, esperada) => {
		expect(velocidad(id as IdEntidad)).toBe(esperada);
	});

	test.each<[IdEntidad, number]>([['wolf', 16], ['zombie', 7]])('%s | por cada 10 acciones del jugador hace %i', (id, esperadas) => {
		const otro = actorEn(id, 15, 4);
		let acciones = 0;
		// Nadie hace nada más que esperar: solo cuenta la cola de turnos.
		const { estados } = otro.aiComp;
		const esperar = { actuar: (actor: Actor) => {
			acciones++;
			return Acciones.esperar(actor);
		} };
		Object.keys(estados).forEach((estado) => {
			(estados as Record<string, unknown>)[estado] = esperar;
		});
		EventManager.reiniciar();
		EventManager.agregar(jugador);
		EventManager.agregar(otro);
		for (let turno = 0; turno < 200; turno++) {
			EventManager.avanzar();
			EventManager.accionDelJugador((actor) => Acciones.esperar(actor));
		}

		expect(acciones / 20).toBeGreaterThan(esperadas - 0.5);
		expect(acciones / 20).toBeLessThan(esperadas + 0.5);
	});

});

describe('la stamina (STM-1 a STM-5)', () => {

	test('el jugador | 60 de máxima, 3 por segundo, y empieza llena', () => {
		expect(Stats.valor(jugador, 'staminaMaxima')).toBe(60);
		expect(Stats.valor(jugador, 'recuperacionDeStamina')).toBe(3);
		expect(staminaDe(jugador)).toBe(60);
		expect(jugador.stamina).toBeUndefined();
	});

	test.each<[string | null, number]>([[null, 1], ['short_sword', 2.5], ['axe', 3]])('atacar con %s | gasta 1 más el peso del arma', (arma, gasto) => {
		if (arma) ponerEquipo(jugador, crear(arma));

		atacar();

		expect(staminaDe(jugador)).toBe(60 - gasto);
	});

	test('el defensor que esquiva gasta 0,5; al que aciertan, nada', () => {
		atacar(0);
		const goblin = tile(5, 4).actor;
		const maxima = Stats.valor(goblin, 'staminaMaxima');
		expect(staminaDe(goblin)).toBe(maxima);

		atacar(99);

		expect(staminaDe(goblin)).toBeCloseTo(maxima - (0.5 * multiplicadorDeGasto(goblin)));
	});

	test('disparar | gasta 1', () => {
		ponerEquipo(jugador, crear('short_bow'));
		agregarAlInventario(jugador, crear('arrow', 5));
		const goblin = actorEn('goblin', 8, 4);
		goblin.statsComp.salud.actual = 1000;
		jugador.visionComp.tilesVisibles = new Set([tile(8, 4)]);

		expect(Acciones.disparar(jugador, tile(8, 4), dadosFijos())).toBe(true);

		expect(staminaDe(jugador)).toBe(59);
	});

	test('dieciséis ataques seguidos con el hacha | agitado; dos turnos sin gastar le devuelven 3 por segundo', () => {
		ponerEquipo(jugador, crear('axe'));
		for (let i = 0; i < 16; i++) {
			atacar();
			regenerar(jugador, 1000);
		}
		expect(staminaDe(jugador)).toBe(12);
		expect(estaAgitado(jugador)).toBe(true);
		expect(Efectos.tiene(jugador, 'winded')).toBe(true);

		regenerar(jugador, 1000);
		regenerar(jugador, 1000);

		expect(staminaDe(jugador)).toBe(18);
		expect(Efectos.tiene(jugador, 'winded')).toBe(false);
	});

	test('un paso caminando | gasta 0,5 y no corta la recuperación: con 20, después de 10 pasos tiene más', () => {
		fijarStamina(jugador, 20);
		for (let i = 0; i < 10; i++) {
			const antes = staminaDe(jugador);
			Acciones.avanzar(jugador, tile(4 + i, 4), tile(5 + i, 4));
			expect(staminaDe(jugador)).toBe(antes - 0.5);
			regenerar(jugador, 1000);
		}

		expect(staminaDe(jugador)).toBe(45);
	});

	test('nadar | gasta 2 y no recupera en ese turno; el pez, lo de caminar', () => {
		tile(5, 4).terreno = EntidadFactory.obtenerDefinicion('deep_water');
		tile(6, 4).terreno = EntidadFactory.obtenerDefinicion('deep_water');
		expect(Acciones.avanzar(jugador, tile(4, 4), tile(5, 4))).toBe(true);
		regenerar(jugador, 1000);
		expect(staminaDe(jugador)).toBe(58);

		tile(7, 4).terreno = EntidadFactory.obtenerDefinicion('deep_water');
		const pez = actorEn('fish' as IdEntidad, 6, 4);
		expect(Acciones.avanzar(pez, tile(6, 4), tile(7, 4))).toBe(true);
		expect(staminaDe(pez)).toBe(Stats.valor(pez, 'staminaMaxima') - 0.5);
	});

	test('en 0 | exhausto: la chance de acertar baja 30 puntos y cada acción cuesta 1,5 veces más', () => {
		const goblin = actorEn('goblin', 5, 4);
		const antes = chanceDeAcertar(jugador, goblin);

		gastarStamina(jugador, 1000);

		expect(staminaDe(jugador)).toBe(0);
		expect(estaExhausto(jugador)).toBe(true);
		expect(Efectos.activos(jugador).map(({ id }) => id)).toEqual(['spent']);
		expect(chanceDeAcertar(jugador, goblin)).toBeCloseTo(antes - 0.3);
		expect(100 / Stats.valor(jugador, 'velocidad')).toBeCloseTo(1.5, 1);
	});

	test('los efectos avisan solo al cambiar', () => {
		const avisos: string[] = [];
		Eventos.suscribir('efectoAplicado', ({ efecto }) => avisos.push(`+${ efecto.id }`));
		Eventos.suscribir('efectoTerminado', ({ efecto }) => avisos.push(`-${ efecto.id }`));

		[14, 10, 5, 0, 0, 3, 8, 16].forEach((valor) => fijarStamina(jugador, valor));

		expect(avisos).toEqual(['+winded', '-winded', '+spent', '-spent', '+winded', '-winded']);
	});

	test('un NPC agitado | no busca con qué curarse', () => {
		const goblin = actorEn('goblin', 5, 4);
		fijarStamina(goblin, 1);

		expect(Efectos.tiene(goblin, 'winded')).toBe(true);
		expect(necesitaCura(goblin)).toBe(false);
	});

	test('curarlo del todo con el debug | la llena', () => {
		fijarStamina(jugador, 5);

		curarDelTodo(jugador);

		expect(staminaDe(jugador)).toBe(60);
		expect(Efectos.activos(jugador)).toEqual([]);
	});

	test('guardar y cargar con 12 | la conserva, con su efecto; llena, no se guarda', () => {
		expect(serializar(jugador).stamina).toBeUndefined();
		fijarStamina(jugador, 12);

		const copia = deserializar(JSON.parse(JSON.stringify(serializar(jugador))));

		expect(staminaDe(copia)).toBe(12);
		expect(Efectos.activos(copia).map(({ id }) => id)).toEqual(['winded']);
		fijarStamina(copia, 60);
		expect(Stats.valor(copia, 'punteria')).toBe(Stats.valor(jugador, 'DEX'));
	});

});

describe('el estorbo (ESB-1 a ESB-3)', () => {

	test('la cota de malla | la esquiva baja 3, el sigilo 6 y lanzar hechizos 6; quitársela los devuelve', () => {
		const stats = ['esquiva', 'sigilo', 'lanzarHechizos'] as const;
		const antes = stats.map((stat) => Stats.valor(jugador, stat));

		ponerEquipo(jugador, crear('chain_mail'));

		expect(Stats.valor(jugador, 'estorbo')).toBe(3);
		expect(stats.map((stat, i) => antes[i] - Stats.valor(jugador, stat))).toEqual([3, 6, 6]);
		expect(Stats.explicar(jugador, 'esquiva').partes).toContainEqual({ tipo: 'suma', valor: -3, nombre: 'bulk', fuente: 'estorbo' });

		sacarEquipo(jugador, 'torso');

		expect(stats.map((stat) => Stats.valor(jugador, stat))).toEqual(antes);
		expect(Stats.valor(jugador, 'estorbo')).toBe(0);
	});

	test('con un escudo también | se suman', () => {
		ponerEquipo(jugador, crear('chain_mail'));
		ponerEquipo(jugador, crear('wooden_shield'));

		expect(Stats.valor(jugador, 'estorbo')).toBe(4);
	});

	test('atacar con estorbo 3 | gasta 9 % más', () => {
		ponerEquipo(jugador, crear('chain_mail'));
		ponerEquipo(jugador, crear('axe'));

		atacar();

		expect(staminaDe(jugador)).toBeCloseTo(60 - (3 * 1.09));
	});

});

describe('el encumbrance (CRG-1 a CRG-3)', () => {

	test.each([
		[30, 'normal', 100, 1],
		[35, 'cargado', 90, 1.25],
		[37.5, 'cargado', 90, 1.25],
		[40, 'muyCargado', 75, 1.5],
		[50, 'sobrecargado', 50, 2],
	] as const)('con %d kg sobre 30 | %s: velocidad %i y gasto × %d', (kg, nivel, rapidez, gasto) => {
		cargar(kg);

		expect(nivelDeEncumbrance(jugador)).toBe(nivel);
		expect(Stats.valor(jugador, 'velocidad')).toBe(rapidez);
		expect(multiplicadorDeGasto(jugador)).toBeCloseTo(gasto);
	});

	test('el límite | lo que lo deja en 40 de 30 kg se recoge; en 61, no', () => {
		cargar(25);
		const troncos = tile(4, 4).agregarItem(crear('log', 3));
		expect(Acciones.recoger(jugador, troncos)).toBe(true);
		expect(pesoCargado(jugador)).toBe(40);

		cargar(56);
		const otro = tile(4, 4).agregarItem(crear('log', 1));
		expect(puedeCargar(jugador, otro)).toBe(false);
		expect(Acciones.recoger(jugador, otro)).toBe(false);
	});

	test('la IA | no levanta lo que la dejaría por encima del 100 %', () => {
		const goblin = actorEn('goblin', 6, 4);
		const maximo = Stats.valor(goblin, 'pesoMaximo');
		const piedras = crear('stone', 1000);

		const entran = cantidadQuePuedeCargar(goblin, piedras);

		expect(pesoCargado(goblin) + (entran * 0.5)).toBeLessThanOrEqual(maximo);
		expect(puedeCargar(goblin, piedras, entran + 1)).toBe(false);
	});

	test('lo que recolecta o craftea | no lo deja con encumbrance: el resto queda en el suelo', () => {
		cargar(22);

		entregar(jugador, [crear('log', 3)]);

		expect(pesoCargado(jugador)).toBe(27);
		expect(tile(4, 4).items.map((item) => [item.id, item.cantidad])).toEqual([['log', 2]]);
	});

	test('un mercader con mucha mercancía | no está cargado: no la lleva encima', () => {
		const mercader = actorEn('merchant', 6, 4);
		agregarAlInventario(mercader, crear('log', 50));

		expect(nivelDeEncumbrance(mercader)).toBe('normal');
		expect(Stats.valor(mercader, 'velocidad')).toBe(100);
	});

	test('quitarse la mochila | puede dejarlo con encumbrance, pero no más allá de lo que levanta', () => {
		cargar(44);
		ponerEquipo(jugador, crear('leather_backpack'));
		expect(nivelDeEncumbrance(jugador)).toBe('cargado');
		expect(motivoParaNoQuitar(jugador, 'espalda')).toBeUndefined();

		agregarAlInventario(jugador, crear('stone', 40));

		expect(pesoCargado(jugador)).toBeGreaterThan(CARGA_MAXIMA * 30);
		expect(motivoParaNoQuitar(jugador, 'espalda')).toBe('You\'d be carrying too much without the leather backpack.');
	});

});

describe('los dormidos de la simulación por cercanía (STM-3)', () => {

	test('al volver a estar cerca | con la stamina llena', () => {
		const goblin = actorEn('goblin', 8, 4);
		fijarStamina(goblin, 3);
		EventManager.reiniciar();
		EventManager.agregar(jugador);
		EventManager.agregar(goblin);
		// Esperando lejos: 60 chunks más allá.
		tile(4, 4).actor = null;
		excavarArea(1500, 0, 1502, 2);
		tile(1500, 1).actor = jugador;
		for (let i = 0; i < 5; i++) {
			EventManager.avanzar();
			EventManager.accionDelJugador((actor) => Acciones.esperar(actor));
		}
		fijarStamina(goblin, 3);
		tile(1500, 1).actor = null;
		tile(4, 4).actor = jugador;
		EventManager.accionDelJugador((actor) => Acciones.esperar(actor));
		EventManager.avanzar();

		expect(staminaDe(goblin)).toBeGreaterThan(3 * 3);
	});

});
