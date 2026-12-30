import { AGUA_DEL_LAGO, conCadaSemilla, mediana } from './curvasDeSupervivencia';

/** El agua sin hervir enferma: el que solo bebe del lago pasa al menos un día enfermo por semana. */
test('el agua del lago | un día enfermo por semana, en la mediana', () => {
	const registros = conCadaSemilla(10, { dias: AGUA_DEL_LAGO.dias, pozo: false });

	expect(mediana(registros.map(({ dias }) => dias.filter(({ enfermo }) => enfermo).length))).toBeGreaterThanOrEqual(AGUA_DEL_LAGO.diasEnfermo);
}, 40 * 60_000);
