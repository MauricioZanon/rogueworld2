import { esJefe } from '../../src/entidades/jefes';
import { obtenerGlobal } from '../../src/mapa/Posicion';
import { usarTiempo } from '../../src/mapa/meteorologia/meteorologia';
import RNG from '../../src/utils/RNG/RNG';
import { pelear } from './arena';
import { enemigosDelEscenario, escenario, MAX_TURNOS_DE_ESCENARIO } from './escenarios';

/** Los escenarios (HBE de `specs/archivo/48-herramientas-de-balance.md`). */

afterAll(() => {
	usarTiempo(null);
});

describe('el campamento (HBE-1, HBE-2)', () => {

	test('de nivel 2 | tiene los bandidos de nivel 2 (un grupo de su nivel) y el jugador afuera, en el borde', () => {
		RNG.setSemilla('campamento');
		const campamento = escenario('campamento', 2);

		expect(enemigosDelEscenario(campamento)).toEqual({ bandit_ambusher: 2, bandit: 1, bandit_archer: 1 });
		const jugador = obtenerGlobal(campamento.jugador.posicion);
		const centro = obtenerGlobal(campamento.centro);
		// La empalizada llega a 7 tiles del centro: el jugador está al sur, del otro lado del portón.
		expect(jugador.y - centro.y).toBeGreaterThan(7);
		expect(campamento.dentro(campamento.jugador)).toBe(true);
	});

	test('la misma semilla | da el mismo campamento', () => {
		const posiciones = (): string[] => {
			RNG.setSemilla('campamento');
			return escenario('campamento', 2).enemigos.map(({ id, posicion }) => `${ id } ${ JSON.stringify(obtenerGlobal(posicion)) }`);
		};

		expect(posiciones()).toEqual(posiciones());
	});

});

describe('los escenarios de los jefes (CRE-3 de `specs/archivo/61-criaturas.md` y LPI-2 de `specs/archivo/62-locaciones-por-nivel.md`)', () => {

	test.each([
		['capitan', 4, 'bandit_captain', 'bandit_veteran'],
		['fortin', 3, 'bandit_captain', 'bandit_veteran'],
		['fortaleza', 5, 'goblin_warchief', 'hobgoblin'],
		['tumulo', 6, 'barrow_lord', 'skeleton_warrior'],
	] as const)('%s de nivel %i | tiene un jefe, el %s, con los suyos', (id, nivel, jefe, guardia) => {
		RNG.setSemilla(id);
		const armado = escenario(id, nivel);
		const enemigos = enemigosDelEscenario(armado);

		expect(enemigos[jefe]).toBe(1);
		expect(enemigos[guardia]).toBeGreaterThan(0);
		expect(armado.enemigos.filter(esJefe)).toHaveLength(1);
		expect(armado.enemigos.every((enemigo) => armado.dentro(enemigo))).toBe(true);
		expect(armado.dentro(armado.jugador)).toBe(true);
	});

	test.each(['capitan', 'fortin', 'fortaleza', 'tumulo'] as const)('%s con el perfil de nivel 1 | se arma con el primer nivel del jefe', (id) => {
		RNG.setSemilla(id);

		expect(escenario(id, 1).enemigos.filter(esJefe)).toHaveLength(1);
	});

	test.each([['fortin', 3], ['fortaleza', 5], ['tumulo', 6]] as const)('el temerario, %s | termina antes del límite', (id, nivel) => {
		RNG.setSemilla(id);

		expect(pelear(escenario(id, nivel)).turnos).toBeLessThan(MAX_TURNOS_DE_ESCENARIO);
	});

});

describe('terminar un escenario (HBE-3)', () => {

	test('el temerario en el campamento | gana, muere o empata antes del límite', () => {
		RNG.setSemilla('campamento');
		const resultado = pelear(escenario('campamento', 1));

		expect(resultado.gano || resultado.murio || resultado.empate).toBe(true);
		expect(resultado.turnos).toBeLessThan(MAX_TURNOS_DE_ESCENARIO);
	});

	test('la manada | de noche, con los lobos de su nivel (tres más uno por nivel)', () => {
		RNG.setSemilla('manada');
		const manada = escenario('manada', 2);

		expect(enemigosDelEscenario(manada)).toEqual({ wolf: 4 });
		expect(pelear(manada).turnos).toBeLessThan(MAX_TURNOS_DE_ESCENARIO);
	});

});
