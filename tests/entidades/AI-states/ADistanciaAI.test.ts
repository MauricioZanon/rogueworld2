import Actor from '../../../src/entidades/Actor';
import ADistanciaAI from '../../../src/entidades/AI-states/ADistanciaAI';
import MagoAI from '../../../src/entidades/AI-states/MagoAI';
import { Efectos } from '../../../src/entidades/efectos/Efectos';
import { motivoParaNoDisparar } from '../../../src/entidades/distancia';
import { itemEn } from '../../../src/entidades/equipo';
import Mapa from '../../../src/mapa/Mapa';
import { EventManager } from '../../../src/utils/event-manager/eventManager';
import { Eventos, EventosDeJuego } from '../../../src/utils/eventos/Eventos';
import { calcularFOV, veElTile } from '../../../src/utils/FOV/FOV';
import RNG from '../../../src/utils/RNG/RNG';
import { actorEn, conVida, distancia, dondeEsta, excavarArea, levantarPared, local, tile, turno } from './mapaDePrueba';
import { conTodoIluminado } from '../../luzDePrueba';
import { yaLoDescubrio } from '../../sigiloDePrueba';

conTodoIluminado();

/** Pelear de lejos y curar a los aliados (spec `specs/archivo/ia-ampliada.md`, punto 3). */

function cantidadDe(actor: Actor, id: string): number {
	return actor.inventarioComp.items.find((item) => item.idDefinicion === id)?.cantidad ?? 0;
}

function escuchar<T extends keyof EventosDeJuego>(evento: T): EventosDeJuego[T][] {
	const recibidos: EventosDeJuego[T][] = [];
	Eventos.suscribir(evento, (datos) => recibidos.push(datos));
	return recibidos;
}

function enCombate<T extends Actor>(actor: T): T {
	actor.aiComp.estadoActual = 'combat';
	return actor;
}

let jugador: Actor;

beforeEach(() => {
	RNG.setSemilla('a distancia');
	Mapa.reiniciar();
	EventManager.reiniciar();
	Eventos.reiniciar();
	// Una sala de 21 × 7 con el jugador en (2, 3).
	excavarArea(0, 0, 20, 6);
	jugador = actorEn('jugador', 2, 3);
});

function verDesdeElJugador(): void {
	calcularFOV(jugador);
}

describe('los NPC ven tiles sin FOV (ADI-1)', () => {

	test('el arquero con el jugador a la vista y a su alcance | puede dispararle', () => {
		const arquero = actorEn('goblin_arquero', 7, 3);
		verDesdeElJugador();

		expect(veElTile(arquero, tile(2, 3))).toBe(true);
		expect(motivoParaNoDisparar(arquero, tile(2, 3))).toBeUndefined();
	});

	test('un tile vacío | lo ve con línea de visión y dentro de su rango', () => {
		const arquero = actorEn('goblin_arquero', 7, 3);
		levantarPared(10, 0, 6);

		expect(veElTile(arquero, tile(4, 1))).toBe(true);
		expect(veElTile(arquero, tile(12, 3))).toBe(false);
		expect(veElTile(arquero, tile(17, 3))).toBe(false);
	});

	test('el jugador | sigue usando su FOV', () => {
		verDesdeElJugador();
		levantarPared(10, 0, 6);

		expect(veElTile(jugador, tile(12, 3))).toBe(true);
	});

});

describe('el arquero (ADI-2)', () => {

	test('usa aDistancia como estado de combate', () => {
		expect(actorEn('goblin_arquero', 7, 3).aiComp.estados.combat).toBeInstanceOf(ADistanciaAI);
	});

	test('con el jugador a 5 tiles y el camino libre | le dispara y no se mueve', () => {
		const arquero = enCombate(actorEn('goblin_arquero', 7, 3));
		verDesdeElJugador();
		const ataques = escuchar('ataque');

		expect(turno(arquero)).toBe(true);

		expect(cantidadDe(arquero, 'flecha')).toBe(11);
		expect(ataques).toHaveLength(1);
		expect(ataques[0]).toMatchObject({ atacante: arquero, objetivo: jugador, tipo: 'disparo' });
		expect(dondeEsta(arquero)).toEqual({ x: 7, y: 3 });
	});

	test('ve al jugador desde idle | pasa a combate y le dispara en el mismo turno', () => {
		const arquero = yaLoDescubrio(actorEn('goblin_arquero', 7, 3));
		verDesdeElJugador();

		turno(arquero);

		expect(arquero.aiComp.estadoActual).toBe('combat');
		expect(cantidadDe(arquero, 'flecha')).toBe(11);
	});

	test('con el jugador adyacente y lugar atrás | se aleja a un tile que no es adyacente al jugador', () => {
		const arquero = enCombate(actorEn('goblin_arquero', 3, 3));
		verDesdeElJugador();
		const ataques = escuchar('ataque');

		turno(arquero);

		expect(distancia(arquero, jugador)).toBe(2);
		expect(ataques).toHaveLength(0);
	});

	test('con el jugador adyacente en un pasillo sin salida | lo golpea', () => {
		Mapa.reiniciar();
		EventManager.reiniciar();
		excavarArea(2, 3, 6, 3);
		jugador = actorEn('jugador', 5, 3);
		const arquero = enCombate(actorEn('goblin_arquero', 6, 3));
		verDesdeElJugador();
		const ataques = escuchar('ataque');

		turno(arquero);

		expect(ataques).toHaveLength(1);
		expect(ataques[0]).toMatchObject({ atacante: arquero, tipo: 'cuerpoACuerpo' });
	});

	test('con un goblin en el medio | no dispara: se mueve', () => {
		actorEn('goblin', 4, 3);
		const arquero = enCombate(actorEn('goblin_arquero', 7, 3));
		verDesdeElJugador();

		turno(arquero);

		expect(cantidadDe(arquero, 'flecha')).toBe(12);
		expect(dondeEsta(arquero)).not.toEqual({ x: 7, y: 3 });
	});

	test('más lejos que su alcance (8) | se acerca', () => {
		const arquero = enCombate(actorEn('goblin_arquero', 11, 3));
		verDesdeElJugador();

		turno(arquero);

		expect(cantidadDe(arquero, 'flecha')).toBe(12);
		expect(distancia(arquero, jugador)).toBe(8);
	});

	test('sin flechas y con la daga | se pone la daga y después pelea cuerpo a cuerpo', () => {
		const arquero = enCombate(actorEn('goblin_arquero', 5, 3));
		const flechas = arquero.inventarioComp.items.find((item) => item.idDefinicion === 'flecha');
		arquero.inventarioComp.items.splice(arquero.inventarioComp.items.indexOf(flechas), 1);
		verDesdeElJugador();

		expect(turno(arquero)).toBe(true);

		expect(itemEn(arquero, 'manoPrincipal').idDefinicion).toBe('daga_oxidada');
		expect(arquero.inventarioComp.items.some((item) => item.idDefinicion === 'arco_corto')).toBe(true);
		expect(dondeEsta(arquero)).toEqual({ x: 5, y: 3 });

		turno(arquero);

		expect(distancia(arquero, jugador)).toBe(2);
	});

	test('sin ver al jugador | va adonde lo vio por última vez', () => {
		const arquero = enCombate(actorEn('goblin_arquero', 8, 3));
		arquero.aiComp.ultimaPosicionVista = local(4, 3);
		EventManager.quitar(jugador);

		turno(arquero);

		expect(dondeEsta(arquero).x).toBe(7);
	});

	test('con 3 de vida | huye en vez de disparar', () => {
		const arquero = enCombate(conVida(actorEn('goblin_arquero', 5, 3), 3));
		verDesdeElJugador();

		turno(arquero);

		expect(arquero.aiComp.estadoActual).toBe('flee');
		expect(cantidadDe(arquero, 'flecha')).toBe(12);
	});

});

describe('el chamán (ADI-3)', () => {

	// Desde el punto 38 es un mago (MAGN-5 de `specs/archivo/contenido-magico.md`): cura como el curandero y, sin maná, pelea como él.
	test('usa mago como estado de combate', () => {
		expect(actorEn('goblin_chaman', 7, 3).aiComp.estados.combat).toBeInstanceOf(MagoAI);
	});

	test('con un goblin herido adyacente | le aplica la hierba', () => {
		const chaman = enCombate(actorEn('goblin_chaman', 5, 3));
		const goblin = conVida(actorEn('goblin', 6, 3), 4);
		verDesdeElJugador();

		expect(turno(chaman)).toBe(true);

		expect(Efectos.tiene(goblin, 'regeneracion')).toBe(true);
		expect(cantidadDe(chaman, 'hierba_curativa')).toBe(2);
	});

	test('con el goblin herido a 3 tiles | da un paso hacia él', () => {
		const chaman = enCombate(actorEn('goblin_chaman', 5, 3));
		const goblin = conVida(actorEn('goblin', 8, 3), 4);
		verDesdeElJugador();

		turno(chaman);

		expect(distancia(chaman, goblin)).toBe(2);
		expect(cantidadDe(chaman, 'hierba_curativa')).toBe(3);
	});

	test('con el goblin herido pero ya curándose, y sin maná | le dispara al jugador', () => {
		const chaman = enCombate(actorEn('goblin_chaman', 5, 3));
		const goblin = conVida(actorEn('goblin', 6, 3), 4);
		Efectos.aplicar(goblin, 'regeneracion');
		chaman.mana = 0;
		verDesdeElJugador();

		turno(chaman);

		expect(cantidadDe(chaman, 'hierba_curativa')).toBe(3);
		expect(cantidadDe(chaman, 'piedra')).toBe(9);
	});

	test('con el goblin sano y sin maná | le dispara al jugador con la honda', () => {
		const chaman = enCombate(actorEn('goblin_chaman', 5, 3));
		actorEn('goblin', 6, 4);
		chaman.mana = 0;
		verDesdeElJugador();
		const ataques = escuchar('ataque');

		turno(chaman);

		expect(cantidadDe(chaman, 'piedra')).toBe(9);
		expect(ataques[0]).toMatchObject({ atacante: chaman, objetivo: jugador, tipo: 'disparo' });
	});

	test('herido él mismo | se cura antes que a nadie', () => {
		const chaman = enCombate(conVida(actorEn('goblin_chaman', 5, 3), 4));
		const goblin = conVida(actorEn('goblin', 6, 3), 4);
		verDesdeElJugador();

		turno(chaman);

		expect(Efectos.tiene(chaman, 'regeneracion')).toBe(true);
		expect(Efectos.tiene(goblin, 'regeneracion')).toBe(false);
	});

});
