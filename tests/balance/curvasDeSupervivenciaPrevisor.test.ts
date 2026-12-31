import { conCadaSemilla, EL_INVIERNO, elInvierno, fraccion, noLoPaso } from './curvasDeSupervivencia';

/** El invierno preparado (BSN-2): con lo que se guarda en el otoño, se pasa. */
test('el invierno del previsor | lo pasan casi todos', () => {
	expect(fraccion(conCadaSemilla(3, elInvierno('previsor')), noLoPaso)).toBeLessThanOrEqual(EL_INVIERNO.previsor);
}, 40 * 60_000);
