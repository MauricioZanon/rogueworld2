import Actor from '../../../src/entidades/Actor';
import EntidadFactory from '../../../src/entidades/EntidadFactory';
import { puedeCargar } from '../../../src/entidades/inventario';
import { regenerar } from '../../../src/entidades/regeneracion';
import { Modificador, Stat, Stats } from '../../../src/entidades/stats/stats';
import Mapa from '../../../src/mapa/Mapa';
import { obtenerLocal } from '../../../src/mapa/Posicion';
import Tile from '../../../src/mapa/Tile';
import { EventManager } from '../../../src/utils/event-manager/eventManager';
import { calcularFOV, puedeVer } from '../../../src/utils/FOV/FOV';
import { conTodoIluminado } from '../../luzDePrueba';
import RNG from '../../../src/utils/RNG/RNG';

const MINUTO = 60_000;

function modificador(stat: Stat, valor: number, tipo: Modificador['tipo'] = 'suma'): Modificador {
	return { fuente: `prueba:${ stat }`, nombre: 'prueba', stat, tipo, valor };
}

/** En `z = 1` todo es pared salvo lo que se excava. */
function tile(x: number, y: number): Tile {
	return Mapa.obtenerTile(obtenerLocal({ x, y, z: 1 }));
}

function excavarArea(x0: number, y0: number, x1: number, y1: number): void {
	for (let x = x0; x <= x1; x++) {
		for (let y = y0; y <= y1; y++) {
			tile(x, y).terreno = EntidadFactory.obtenerDefinicion('dirt_floor');
			tile(x, y).actor = null;
		}
	}
}

let jugador: Actor;

beforeEach(() => {
	RNG.setSemilla('derivados');
	Mapa.reiniciar();
	EventManager.reiniciar();
	jugador = EntidadFactory.crearEntidad('player');
});

describe('vida máxima (DER-1, DER-4, DER-8)', () => {

	test.each([
		['player', 50],
		['goblin', 10],
		['skeleton', 10],
		['zombie', 20],
	] as const)('un %s nuevo | %i de vida máxima y de vida actual', (id, vida) => {
		const actor = EntidadFactory.crearEntidad(id);

		expect(Stats.valor(actor, 'saludMaxima')).toBe(vida);
		expect(actor.statsComp.salud.actual).toBe(vida);
	});

	test('herido a 48/50, -2 de CON | la actual baja a 40; al quitarlo, la máxima vuelve a 50 y la actual sigue en 40', () => {
		jugador.statsComp.salud.actual = 48;
		const debilidad = modificador('CON', -2);

		Stats.agregarModificador(jugador, debilidad);

		expect(Stats.valor(jugador, 'saludMaxima')).toBe(40);
		expect(jugador.statsComp.salud.actual).toBe(40);

		Stats.quitarModificadores(jugador, debilidad.fuente);

		expect(Stats.valor(jugador, 'saludMaxima')).toBe(50);
		expect(jugador.statsComp.salud.actual).toBe(40);
	});

	test('regenerando con +2 de CON | llega a 60 y no pasa', () => {
		Stats.agregarModificador(jugador, modificador('CON', 2));

		regenerar(jugador, 100_000 * MINUTO);

		expect(jugador.statsComp.salud.actual).toBe(60);
	});

});

describe('peso máximo (DER-1, DER-5)', () => {

	test('el jugador | 30 kg; con +2 de STR, 36', () => {
		expect(Stats.valor(jugador, 'pesoMaximo')).toBe(30);

		Stats.agregarModificador(jugador, modificador('STR', 2));

		expect(Stats.valor(jugador, 'pesoMaximo')).toBe(36);
	});

	test('con -2 de STR (24 kg) | no puede cargar un item que lo haría pasar del doble, 48 kg', () => {
		jugador.inventarioComp.items.length = 0;
		while (jugador.inventarioComp.items.length < 16) {
			jugador.inventarioComp.items.push(EntidadFactory.crearItem('wooden_shield'));
		}
		const escudo = EntidadFactory.crearItem('wooden_shield');
		expect(puedeCargar(jugador, escudo)).toBe(true);

		Stats.agregarModificador(jugador, modificador('STR', -2));

		expect(puedeCargar(jugador, escudo)).toBe(false);
	});

});

describe('velocidad (DER-6)', () => {

	/** Cuánto cuesta una acción del jugador con la semilla fija. */
	function costoDeUnaAccion(): number {
		EventManager.reiniciar();
		EventManager.agregar(jugador);
		jugador.aiComp.proximoTurno = 0;
		RNG.setSemilla('velocidad');
		EventManager.accionDelJugador(() => true);
		return jugador.aiComp.proximoTurno;
	}

	test('velocidad 100 | el costo es el mismo que antes (el número del RNG)', () => {
		RNG.setSemilla('velocidad');
		const esperado = RNG.getRandomEntre(900, 1100);

		expect(Stats.valor(jugador, 'velocidad')).toBe(100);
		expect(costoDeUnaAccion()).toBe(esperado);
	});

	test('velocidad ×2 | la acción cuesta la mitad', () => {
		const normal = costoDeUnaAccion();

		Stats.agregarModificador(jugador, modificador('velocidad', 2, 'multiplicador'));

		expect(Stats.valor(jugador, 'velocidad')).toBe(200);
		expect(costoDeUnaAccion()).toBe(Math.round(normal / 2));
	});

	test('una velocidad muy baja | no baja de 10', () => {
		Stats.agregarModificador(jugador, modificador('velocidad', -1000));

		expect(Stats.valor(jugador, 'velocidad')).toBe(10);
	});

});

describe('rango de visión (DER-7)', () => {

	// Es el rango, no la luz: bajo tierra, iluminado.
	conTodoIluminado();

	beforeEach(() => {
		excavarArea(0, 0, 40, 2);
	});

	test('el jugador con -10 de rango | ve menos tiles', () => {
		tile(1, 1).actor = jugador;
		calcularFOV(jugador);
		const antes = jugador.visionComp.tilesVisibles.size;

		Stats.agregarModificador(jugador, modificador('rangoVision', -10));
		calcularFOV(jugador);

		expect(jugador.visionComp.tilesVisibles.size).toBeLessThan(antes);
		expect(jugador.visionComp.tilesVisibles.has(tile(15, 1))).toBe(false);
		expect(jugador.visionComp.tilesVisibles.has(tile(9, 1))).toBe(true);
	});

	test('un goblin (rango 9) a 12 tiles de un zombi | no lo ve; con +5 de rango, sí', () => {
		const goblin = EntidadFactory.crearEntidad('goblin');
		const zombi = EntidadFactory.crearEntidad('zombie');
		tile(1, 1).actor = goblin;
		tile(13, 1).actor = zombi;

		expect(puedeVer(goblin, zombi)).toBe(false);

		Stats.agregarModificador(goblin, modificador('rangoVision', 5));

		expect(puedeVer(goblin, zombi)).toBe(true);
	});

});
