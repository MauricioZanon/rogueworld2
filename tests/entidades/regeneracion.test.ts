import Entidad from '../../src/entidades/Entidad';
import EntidadFactory from '../../src/entidades/EntidadFactory';
import { regenerar } from '../../src/entidades/regeneracion';
import Mapa from '../../src/mapa/Mapa';
import { obtenerLocal } from '../../src/mapa/Posicion';
import { EventManager } from '../../src/utils/event-manager/eventManager';
import RNG from '../../src/utils/RNG/RNG';
import { Stats } from '../../src/entidades/stats/stats';

const MINUTO = 60_000;

let jugador: Entidad;

beforeEach(() => {
	RNG.setSemilla('regeneracion');
	Mapa.reiniciar();
	EventManager.reiniciar();
	jugador = EntidadFactory.crearEntidad('jugador');
});

describe('regenerar', () => {

	test('un minuto de juego | suma `regeneracion` puntos de salud', () => {
		const { regeneracion } = jugador.statsComp.salud;
		const max = Stats.valor(jugador, 'saludMaxima');
		jugador.statsComp.salud.actual = max - 5;

		regenerar(jugador, MINUTO);

		expect(jugador.statsComp.salud.actual).toBeCloseTo(max - 5 + regeneracion);
	});

	test('el doble de tiempo | regenera el doble', () => {
		const max = Stats.valor(jugador, 'saludMaxima');
		jugador.statsComp.salud.actual = max - 5;
		regenerar(jugador, MINUTO);
		const enUnMinuto = jugador.statsComp.salud.actual - (max - 5);
		jugador.statsComp.salud.actual = max - 5;

		regenerar(jugador, 2 * MINUTO);

		expect(jugador.statsComp.salud.actual - (max - 5)).toBeCloseTo(2 * enUnMinuto);
	});

	test('mucho tiempo | no pasa de la salud máxima', () => {
		jugador.statsComp.salud.actual = 1;

		regenerar(jugador, 1000 * MINUTO);

		expect(jugador.statsComp.salud.actual).toBe(Stats.valor(jugador, 'saludMaxima'));
	});

	test('un actor muerto | no revive', () => {
		jugador.statsComp.salud.actual = 0;

		regenerar(jugador, 1000 * MINUTO);

		expect(jugador.statsComp.salud.actual).toBe(0);
	});

	test('un actor sin regeneración (esqueleto) | no cambia', () => {
		const esqueleto = EntidadFactory.crearEntidad('esqueleto');
		esqueleto.statsComp.salud.actual = 1;

		regenerar(esqueleto, 1000 * MINUTO);

		expect(esqueleto.statsComp.salud.actual).toBe(1);
	});

});

describe('regeneración en la cola de turnos', () => {

	test('el jugador herido espera 60 turnos | regenera según el tiempo que pasó', () => {
		Mapa.obtenerTile(obtenerLocal({ x: 0, y: 0, z: 1 })).terreno = EntidadFactory.obtenerDefinicion('piso_tierra');
		Mapa.obtenerTile(obtenerLocal({ x: 0, y: 0, z: 1 })).actor = jugador;
		EventManager.agregar(jugador);
		const { regeneracion } = jugador.statsComp.salud;
		const max = Stats.valor(jugador, 'saludMaxima');
		jugador.statsComp.salud.actual = max - 20;
		const inicio = jugador.aiComp.proximoTurno;

		for (let i = 0; i < 60; i++) {
			expect(EventManager.accionDelJugador(() => true)).toBe(true);
		}

		const minutos = (jugador.aiComp.proximoTurno - inicio) / MINUTO;
		expect(jugador.statsComp.salud.actual).toBeCloseTo(max - 20 + (regeneracion * minutos));
	});

});
