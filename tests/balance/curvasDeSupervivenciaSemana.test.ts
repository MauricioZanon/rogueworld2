import { conCadaSemilla, fraccion, pasoHambreOSed, PRIMERA_SEMANA } from './curvasDeSupervivencia';

/** La curva de la primera semana (BSI-3): se sobrevive, pero no sobra la comida. */
test('la primera semana | el previsor sobrevive y pasa hambre o sed', () => {
	const registros = conCadaSemilla(10, { dias: PRIMERA_SEMANA.dias });

	expect(fraccion(registros, ({ vivo }) => vivo)).toBeGreaterThanOrEqual(PRIMERA_SEMANA.sobrevive);
	expect(fraccion(registros, pasoHambreOSed)).toBeGreaterThan(PRIMERA_SEMANA.pasaHambreOSed);
}, 40 * 60_000);
