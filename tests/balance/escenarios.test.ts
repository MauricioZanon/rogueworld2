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

	test('de nivel 2 | tiene los bandidos de nivel 2 (2 + nivel, uno de cada tres arquero) y el jugador afuera, en el borde', () => {
		RNG.setSemilla('campamento');
		const campamento = escenario('campamento', 2);

		expect(enemigosDelEscenario(campamento)).toEqual({ bandit: 3, bandit_archer: 1 });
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
