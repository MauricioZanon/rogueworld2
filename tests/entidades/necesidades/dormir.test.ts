import { Actividades } from '../../../src/entidades/actividades/Actividades';
import { ACELERACION_AL_DORMIR } from '../../../src/entidades/actividades/dormir';
import { duerme } from '../../../src/entidades/actividades/durmiendo';
import { avisar } from '../../../src/entidades/AI-states/aviso';
import Actor from '../../../src/entidades/Actor';
import Entidad from '../../../src/entidades/Entidad';
import EntidadFactory from '../../../src/entidades/EntidadFactory';
import { Necesidades } from '../../../src/entidades/necesidades/Necesidades';
import { Stats } from '../../../src/entidades/stats/stats';
import Mapa from '../../../src/mapa/Mapa';
import { obtenerLocal } from '../../../src/mapa/Posicion';
import Tile from '../../../src/mapa/Tile';
import { EventManager } from '../../../src/utils/event-manager/eventManager';
import { Eventos, EventosDeJuego } from '../../../src/utils/eventos/Eventos';
import { calcularFOV } from '../../../src/utils/FOV/FOV';
import RNG from '../../../src/utils/RNG/RNG';
import { Tiempo } from '../../../src/utils/tiempo/Tiempo';
import { queSeVe } from '../../../src/vistas/gamescreen/utils/queSeVe';

/** Dormir (spec `specs/archivo/15-necesidades.md`, punto 4). */

const MINUTO = 60_000;
const HORA = 60 * MINUTO;

/** La habitación de prueba, en el nivel `z` (0: la superficie, al aire libre; 1: bajo tierra). */
function tile(x: number, y: number, z = 1): Tile {
	return Mapa.obtenerTile(obtenerLocal({ x, y, z }));
}

/** Un goblin quieto en el tile, fuera de la cola de turnos: su IA no actúa. */
function ponerGoblin(x: number, y: number): Entidad {
	const goblin = EntidadFactory.crearEntidad('goblin');
	EventManager.quitar(goblin);
	tile(x, y).actor = goblin;
	return goblin;
}

/** Como el game loop: avanza mientras el jugador tiene una actividad en curso (con un tope de llamadas). */
function avanzarMientrasDuerma(llamadas = 5000): void {
	for (let i = 0; i < llamadas && Actividades.enCurso(jugador); i++) {
		EventManager.avanzar({ pasosDeActividad: 20 });
	}
}

function prepararHabitacion(z: number): void {
	for (let x = 0; x <= 12; x++) {
		for (let y = 0; y <= 4; y++) {
			tile(x, y, z).terreno = EntidadFactory.obtenerDefinicion('dirt_floor');
			tile(x, y, z).feature = null;
			tile(x, y, z).actor = null;
		}
	}
}

let jugador: Actor;
let interrumpidas: EventosDeJuego['actividadInterrumpida'][];

function ponerJugador(z = 1): void {
	jugador = EntidadFactory.crearEntidad('player');
	tile(1, 1, z).actor = jugador;
	// Sin hambre ni sed: que no despierte por eso.
	jugador.carencias = { hunger: 0, thirst: 0, fatigue: 960 };
	calcularFOV(jugador);
}

beforeEach(() => {
	RNG.setSemilla('dormir');
	Mapa.reiniciar();
	EventManager.reiniciar();
	// Estos tests miden las actividades de a un paso: los pasos grandes están en `pasosGrandes.test.ts`.
	EventManager.usarPasosGrandes(false);
	Eventos.reiniciar();
	Tiempo.reiniciar();
	interrumpidas = [];
	Eventos.suscribir('actividadInterrumpida', (datos) => interrumpidas.push(datos));
	prepararHabitacion(1);
	ponerJugador();
});

describe('empezar y terminar (DOR-1)', () => {

	test('con cansancio 300 | no puede dormir', () => {
		jugador.carencias.fatigue = 300;

		expect(Actividades.motivoParaEmpezar(jugador, 'dormir')).toBe('You aren\'t tired enough to sleep.');
	});

	test('un goblin (sin cansancio) | no necesita dormir', () => {
		expect(Actividades.motivoParaEmpezar(ponerGoblin(10, 4), 'dormir')).toBe('You don\'t need to sleep.');
	});

	test('con cansancio 960 bajo tierra | duerme ≈ 320 min y termina descansado', () => {
		expect(Actividades.empezar(jugador, 'dormir')).toBe(true);
		expect(duerme(jugador)).toBe(true);

		avanzarMientrasDuerma();

		expect(jugador.actividad).toBeUndefined();
		expect(Necesidades.carencia(jugador, 'fatigue')).toBe(0);
		expect(Tiempo.obtenerTranscurrido() / MINUTO).toBeCloseTo(320, -1);
	});

	test('en la superficie | tarda un tercio más', () => {
		EventManager.reiniciar();
		prepararHabitacion(0);
		ponerJugador(0);

		Actividades.empezar(jugador, 'dormir');
		avanzarMientrasDuerma();

		expect(Necesidades.carencia(jugador, 'fatigue')).toBe(0);
		expect(Tiempo.obtenerTranscurrido() / MINUTO).toBeCloseTo(320 * 4 / 3, -1);
	});

	test('el progreso | es el tiempo dormido contra el estimado', () => {
		Actividades.empezar(jugador, 'dormir');

		const progreso = Actividades.progreso(jugador);

		expect(progreso).toMatchObject({ tipo: 'tiempo', fraccion: 0, transcurrido: 0 });
		expect(progreso.tipo === 'tiempo' && progreso.total).toBeCloseTo(320 * MINUTO);
	});

});

describe('las necesidades mientras duerme (DOR-2)', () => {

	test('6 h dormido | el hambre sube la mitad: 180', () => {
		jugador.carencias.fatigue = 2100;
		Actividades.empezar(jugador, 'dormir');

		Necesidades.avanzar(jugador, 6 * HORA);

		expect(Necesidades.carencia(jugador, 'hunger')).toBeCloseTo(180);
		expect(Necesidades.carencia(jugador, 'fatigue')).toBeCloseTo(2100 - (3 * 360));
	});

	test('con la actividad pausada | no duerme: las necesidades crecen normal', () => {
		Actividades.empezar(jugador, 'dormir');
		Actividades.detener(jugador);

		Necesidades.avanzar(jugador, HORA);

		expect(duerme(jugador)).toBe(false);
		expect(Necesidades.carencia(jugador, 'fatigue')).toBeCloseTo(960 + 60);
	});

});

describe('despertarse (DOR-3)', () => {

	test('un goblin entra en la vista, lejos | no lo despierta', () => {
		Actividades.empezar(jugador, 'dormir');
		EventManager.avanzar({ pasosDeActividad: 1 });

		ponerGoblin(10, 4);
		calcularFOV(jugador);
		for (let i = 0; i < 20; i++) EventManager.avanzar({ pasosDeActividad: 5 });

		expect(duerme(jugador)).toBe(true);
		expect(interrumpidas).toEqual([]);
	});

	test('un goblin a 3 tiles con WIS 100 | lo despierta', () => {
		Stats.agregarModificador(jugador, { fuente: 'prueba', nombre: 'prueba', stat: 'WIS', tipo: 'suma', valor: 90 });
		Actividades.empezar(jugador, 'dormir');
		EventManager.avanzar({ pasosDeActividad: 1 });

		ponerGoblin(4, 1);
		EventManager.avanzar({ pasosDeActividad: 1 });

		expect(interrumpidas.map(({ motivo }) => motivo)).toEqual(['something woke you up']);
		expect(duerme(jugador)).toBe(false);
	});

	test('un goblin que grita a 5 tiles | lo despierta', () => {
		Actividades.empezar(jugador, 'dormir');
		const goblin = ponerGoblin(6, 1);

		avisar(goblin, jugador);

		expect(interrumpidas.map(({ motivo }) => motivo)).toEqual(['a shout woke you up']);
	});

	test('un grito lejos | no lo despierta', () => {
		Actividades.empezar(jugador, 'dormir');
		// A 11 tiles: más lejos que su radio de aviso (8).
		const goblin = ponerGoblin(12, 4);

		avisar(goblin, jugador);

		expect(interrumpidas).toEqual([]);
	});

	test('recibir daño | lo despierta', () => {
		Actividades.empezar(jugador, 'dormir');
		EventManager.avanzar({ pasosDeActividad: 1 });

		jugador.statsComp.salud.actual -= 3;
		EventManager.avanzar({ pasosDeActividad: 1 });

		expect(interrumpidas.map(({ motivo }) => motivo)).toEqual(['you are losing health']);
	});

});

describe('más rápido (DOR-4)', () => {

	test('una llamada a avanzar | da ACELERACION_AL_DORMIR veces los pasos', () => {
		Actividades.empezar(jugador, 'dormir');

		EventManager.avanzar({ pasosDeActividad: 2 });

		// El primer paso solo toma lo que ve: los demás pasan ≈ 1 segundo cada uno.
		expect(jugador.actividad.transcurrido / 1000).toBeGreaterThan(2 * ACELERACION_AL_DORMIR * 0.8);
	});

});

describe('no ve (DOR-5)', () => {

	test('un tile visible con el jugador dormido | se ve como recordado', () => {
		const visible = tile(2, 2);
		expect(queSeVe(visible, jugador.visionComp).tipo).toBe('visible');

		Actividades.empezar(jugador, 'dormir');

		expect(queSeVe(visible, jugador.visionComp, duerme(jugador)).tipo).toBe('recordado');
	});

});
