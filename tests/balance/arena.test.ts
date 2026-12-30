import EntidadFactory from '../../src/entidades/EntidadFactory';
import { obtenerGlobal } from '../../src/mapa/Posicion';
import { usarLuzNatural } from '../../src/utils/FOV/luz';
import { EventManager } from '../../src/utils/event-manager/eventManager';
import { Tiempo } from '../../src/utils/tiempo/Tiempo';
import RNG from '../../src/utils/RNG/RNG';
import { crearArena, MAX_TURNOS_DE_ARENA, pelear, simular } from './arena';

/** La arena (HBA de `specs/archivo/48-herramientas-de-balance.md`). */

afterAll(() => {
	usarLuzNatural(null);
});

describe('armar la arena (HBA-1)', () => {

	test('una sala de piso con paredes | el jugador al oeste y los enemigos al este, todos en la cola, el jugador primero', () => {
		RNG.setSemilla('arena');
		const arena = crearArena({ enemigos: ['goblin', 'goblin'] });

		expect(arena.tile(-1, 0).terreno.id).toBe('dirt_wall');
		expect(arena.tile(15, 14).terreno.id).toBe('dirt_wall');
		expect(arena.tile(0, 0).terreno.id).toBe('dirt_floor');
		expect(arena.tile(14, 14).terreno.id).toBe('dirt_floor');
		const x = (actor: typeof arena.jugador): number => obtenerGlobal(actor.posicion).x - obtenerGlobal(arena.posicion(0, 0)).x;
		expect(x(arena.jugador)).toBe(1);
		arena.enemigos.forEach((enemigo) => expect(x(enemigo)).toBeGreaterThanOrEqual(12));
		expect(EventManager.obtenerCola()[0]).toBe(arena.jugador);
		expect(EventManager.obtenerCola()).toEqual(expect.arrayContaining([...arena.enemigos]));
	});

	test('reinicia el mapa, la cola y el reloj | lo de una arena anterior no queda', () => {
		RNG.setSemilla('arena');
		const primera = crearArena({ enemigos: ['goblin'] });
		pelear(primera);
		const segunda = crearArena({ enemigos: ['goblin'] });

		expect(Tiempo.obtenerTranscurrido()).toBe(0);
		expect(EventManager.obtenerCola()).toHaveLength(2);
		expect(EventManager.obtenerCola()).not.toContain(primera.jugador);
		expect(segunda.tile(0, 0).actor).toBeNull();
	});

});

describe('pelear (HBA-2, HBA-3)', () => {

	test('la misma semilla | da el mismo resultado dos veces; semillas distintas pueden dar otro', () => {
		const armar = (): ReturnType<typeof crearArena> => crearArena({ enemigos: ['goblin', 'goblin'] });
		const una = simular(armar, 10, 'repetible');
		const otra = simular(armar, 10, 'repetible');
		const distinta = simular(armar, 10, 'otra semilla');

		expect(otra.resultados).toEqual(una.resultados);
		expect(distinta.resultados).not.toEqual(una.resultados);
	});

	test('un jugador sin arma contra un conejo encerrado | lo mata o empata, y nunca se cuelga', () => {
		RNG.setSemilla('conejo');
		const resultado = pelear(crearArena({ enemigos: ['rabbit'], jugador: () => EntidadFactory.crearEntidad('player') }));

		expect(resultado.gano || resultado.empate).toBe(true);
		expect(resultado.murio).toBe(false);
		expect(resultado.turnos).toBeLessThanOrEqual(MAX_TURNOS_DE_ARENA);
	});

	test('un goblin que huye y sale de la sala | está fuera de la pelea: el jugador gana sin matarlo', () => {
		RNG.setSemilla('huida');
		const arena = crearArena({
			ancho: 7,
			alto: 7,
			enemigos: [{ id: 'goblin', x: 5, y: 3 }],
			salidas: [{ x: 7, y: 3 }],
		});
		const [goblin] = arena.enemigos;
		// Con poca vida, huye apenas entra en combate (`huyeConVida`).
		goblin.statsComp.salud.actual = 2;

		const resultado = pelear(arena);

		expect(resultado.gano).toBe(true);
		expect(goblin.aiComp.estaActivo).toBe(true);
		expect(arena.dentro(goblin)).toBe(false);
	});

	test('el resultado | cuenta los turnos, el tiempo de juego, la vida perdida y los golpes recibidos', () => {
		RNG.setSemilla('resultado');
		const arena = crearArena({ enemigos: ['goblin', 'goblin', 'goblin'] });
		const resultado = pelear(arena);

		expect(resultado.turnos).toBeGreaterThan(0);
		expect(resultado.tiempo).toBeGreaterThan(resultado.turnos * 500);
		expect(resultado.golpesRecibidos).toBeGreaterThan(0);
		expect(resultado.vidaPerdida).toBeGreaterThan(0);
		expect(resultado.vidaPerdida).toBeLessThanOrEqual(1);
		// Las que quedaron malheridas, por su id.
		expect(Array.isArray(resultado.partesDañadas)).toBe(true);
	});

	test('el límite de turnos | una pelea que no termina es un empate', () => {
		RNG.setSemilla('empate');
		const resultado = pelear(crearArena({ enemigos: ['bear'] }), { maxTurnos: 3 });

		expect(resultado).toMatchObject({ empate: true, gano: false, murio: false, turnos: 3 });
	});

});

describe('simular (HBA-4)', () => {

	test('las fracciones de cada final | suman 1, con el promedio y la mediana de cada medida', () => {
		const resumen = simular(() => crearArena({ enemigos: ['wolf', 'wolf', 'wolf'] }), 20, 'fracciones');

		expect(resumen.peleas).toBe(20);
		expect(resumen.victorias + resumen.muertes + resumen.empates + resumen.escapes).toBeCloseTo(1);
		expect(resumen.vidaPerdida.mediana).toBeGreaterThan(0);
		expect(resumen.turnos.promedio).toBeGreaterThan(0);
	});

	// Por turno y no por pelea: desde el balance (64) una pelea dura casi el doble de turnos, y eso no es que la arena sea más lenta. En el CI, con los
	// demás tests a la par, un turno tarda unos 3,7 ms.
	test('cien peleas de nivel 1 contra un goblin | tardan menos de 6 ms por turno', () => {
		const inicio = Date.now();
		const { turnos } = simular(() => crearArena({ enemigos: ['goblin'] }), 100, 'rapido');

		expect((Date.now() - inicio) / (turnos.promedio * 100)).toBeLessThan(6);
	});

});
