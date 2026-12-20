import Actor from '../../../src/entidades/Actor';
import Acciones from '../../../src/entidades/acciones/Acciones';
import { Rastro, TURNOS_DE_RASTRO } from '../../../src/entidades/AI-states/rastro';
import EntidadFactory from '../../../src/entidades/EntidadFactory';
import Mapa from '../../../src/mapa/Mapa';
import { EventManager } from '../../../src/utils/event-manager/eventManager';
import { Eventos, EventosDeJuego } from '../../../src/utils/eventos/Eventos';
import { actualizarVision, calcularFOV } from '../../../src/utils/FOV/FOV';
import { reiniciarEstadoDePartida } from '../../../src/utils/partida/reiniciarPartida';
import RNG from '../../../src/utils/RNG/RNG';
import { IdEntidad } from '../../../src/types/types';
import { conTodoIluminado } from '../../luzDePrueba';
import { actorEn, distancia, dondeEsta, excavarArea, local, tile } from './mapaDePrueba';

conTodoIluminado();

/** Rastrear (spec `specs/archivo/51-ia-tactica.md`, punto 3). */

function escuchar<T extends keyof EventosDeJuego>(evento: T): EventosDeJuego[T][] {
	const recibidos: EventosDeJuego[T][] = [];
	Eventos.suscribir(evento, (datos) => recibidos.push(datos));
	return recibidos;
}

let jugador: Actor;

beforeEach(() => {
	RNG.setSemilla('rastro');
	reiniciarEstadoDePartida();
	Eventos.reiniciar();
});

/** El jugador hace su turno y actúan los demás. */
function turnoDelJugador(accion: (actor: Actor) => boolean): void {
	EventManager.avanzar();
	if (!EventManager.accionDelJugador((actor) => accion(actor as Actor))) throw new Error('El jugador no consumió el turno');
	EventManager.avanzar();
}

/** El jugador pisa (sin pasar por el turno) una posición, en el turno actual. */
function pisar(x: number, y: number, turno = EventManager.obtenerTurnoActual()): void {
	Rastro.dejarRastro(local(x, y), turno);
}

describe('el rastro (IAS-1)', () => {

	beforeEach(() => {
		excavarArea(0, 0, 10, 10);
		jugador = actorEn('player', 1, 1);
	});

	test('cada paso del jugador | deja rastro con su turno; los de otro actor, no', () => {
		const lobo = actorEn('wolf', 5, 5);
		Acciones.avanzar(jugador, tile(1, 1), tile(2, 1));
		Acciones.avanzar(lobo, tile(5, 5), tile(6, 5));

		expect(Rastro.rastroEn(local(2, 1))).toBe(EventManager.obtenerTurnoActual());
		expect(Rastro.cuantos()).toBe(1);
	});

	test('más viejo que TURNOS_DE_RASTRO | ya no está', () => {
		pisar(1, 1, 0);
		const limite = TURNOS_DE_RASTRO * 1000;

		pisar(2, 1, limite);
		expect(Rastro.cuantos()).toBe(2);
		pisar(3, 1, limite + 1);
		expect(Rastro.cuantos()).toBe(2);
		expect(Rastro.rastroEn(local(1, 1))).toBeUndefined();
	});

	test('el agua | no guarda rastro', () => {
		tile(2, 1).terreno = EntidadFactory.obtenerDefinicion('shallow_water');
		pisar(2, 1);

		expect(Rastro.rastroEn(local(2, 1))).toBeUndefined();
	});

	test('al cambiar de nivel o empezar otra partida | se vacía', () => {
		pisar(1, 1);
		pisar(2, 1);
		Rastro.dejarRastro(local(2, 1, 2), 5);
		expect(Rastro.cuantos()).toBe(1);

		reiniciarEstadoDePartida();
		expect(Rastro.cuantos()).toBe(0);
	});

	test('siguientePisada | la más reciente de al lado, y más nueva que la propia', () => {
		const lobo = actorEn('wolf', 5, 5);
		expect(Rastro.siguientePisada(lobo)).toBeNull();
		pisar(4, 4, 100);
		pisar(5, 5, 200);
		pisar(6, 5, 300);
		pisar(6, 4, 400);

		EventManager.agregar(lobo);
		expect(Rastro.siguientePisada(lobo)).toBe(tile(6, 4));
		tile(6, 4).terreno = EntidadFactory.obtenerDefinicion('dirt_wall');
		expect(Rastro.siguientePisada(lobo)).toBe(tile(6, 5));
	});

});

describe('seguirlo (IAS-2)', () => {

	/** Un pasillo hacia el este desde (0, 1) que dobla en x = 8 hacia el sur hasta (8, 18), y otro que sigue hacia el este. */
	function esquina(): void {
		excavarArea(0, 1, 16, 1);
		excavarArea(8, 1, 8, 24);
	}

	/** El actor persigue al jugador, que está en (6, 1), dobla la esquina y se aleja hacia el sur `pasos` tiles, sin hacer ruido. */
	function escaparPorLaEsquina(id: IdEntidad, pasos: number): Actor {
		jugador = actorEn('player', 6, 1);
		jugador.sigiloso = true;
		calcularFOV(jugador);
		const perseguidor = actorEn(id, 1, 1);
		perseguidor.aiComp.estadoActual = 'combat';
		perseguidor.aiComp.ultimaPosicionVista = { ...jugador.posicion };
		// El jugador ya está lejos cuando el otro llega a la esquina: se lo mueve sin darle turnos.
		EventManager.quitar(perseguidor);
		const camino = [[7, 1], ...Array.from({ length: pasos }, (_, i) => [8, 2 + i])];
		camino.forEach(([x, y]) => {
			Acciones.avanzar(jugador, Mapa.obtenerTile(jugador.posicion), tile(x, y));
			EventManager.accionDelJugador(Acciones.esperar);
			EventManager.avanzar();
		});
		actualizarVision(jugador);
		perseguidor.aiComp.proximoTurno = EventManager.obtenerTurnoActual();
		EventManager.agregar(perseguidor);
		return perseguidor;
	}

	test('un lobo | llega a la esquina y lo sigue hasta encontrarlo', () => {
		esquina();
		const encontrados = escuchar('rastro');
		const lobo = escaparPorLaEsquina('wolf', 20);
		expect(distancia(lobo, jugador)).toBeGreaterThan(10);

		for (let i = 0; i < 40 && distancia(lobo, jugador) > 1; i++) turnoDelJugador(Acciones.esperar);

		expect(distancia(lobo, jugador)).toBe(1);
		expect(encontrados).toEqual([{ actor: lobo }]);
	});

	test('un goblin, que no rastrea | va a la última posición y después busca al azar cerca', () => {
		esquina();
		const goblin = escaparPorLaEsquina('goblin', 20);
		let llego = false;

		for (let i = 0; i < 25; i++) {
			turnoDelJugador(Acciones.esperar);
			llego = llego || (dondeEsta(goblin).x === 6 && dondeEsta(goblin).y === 1);
			expect(dondeEsta(goblin).y).toBeLessThanOrEqual(5);
		}

		expect(llego).toBe(true);
		expect(goblin.aiComp.encontroElRastro).toBe(false);
	});

	test('cruzando agua poco profunda | el lobo pierde el rastro en la orilla', () => {
		excavarArea(0, 1, 40, 1);
		[10, 11].forEach((x) => {
			tile(x, 1).terreno = EntidadFactory.obtenerDefinicion('shallow_water');
		});
		jugador = actorEn('player', 40, 1);
		for (let x = 2; x <= 30; x++) pisar(x, 1, x);
		const lobo = actorEn('wolf', 2, 1);
		lobo.aiComp.estadoActual = 'searching';
		const { estados } = lobo.aiComp;

		let masLejos = 0;
		for (let i = 0; i < 10; i++) {
			estados.searching.actuar(lobo);
			masLejos = Math.max(masLejos, dondeEsta(lobo).x);
		}

		expect(masLejos).toBeLessThanOrEqual(9 + 4);
		expect(lobo.aiComp.busqueda.centro).toEqual(local(9, 1));
		expect(lobo.aiComp.busqueda.turnosRestantes).toBeLessThan(20);
	});

	test('sin rastro, con una búsqueda en otro lado (un ruido) | va hasta ahí y después busca alrededor', () => {
		excavarArea(0, 0, 12, 4);
		jugador = actorEn('player', 0, 20);
		const goblin = actorEn('goblin', 1, 2);
		goblin.aiComp.estadoActual = 'searching';
		goblin.aiComp.busqueda = { centro: local(6, 2), turnosRestantes: 20 };

		for (let i = 0; i < 5; i++) goblin.aiComp.estados.searching.actuar(goblin);
		expect(dondeEsta(goblin)).toEqual({ x: 6, y: 2 });
		goblin.aiComp.estados.searching.actuar(goblin);
		expect(goblin.aiComp.busqueda).toMatchObject({ llego: true, turnosRestantes: 14 });
	});

});
