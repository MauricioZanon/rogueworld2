import { conCadaSemilla, EL_INVIERNO, elInvierno, fraccion, noLoPaso } from './curvasDeSupervivencia';

/** El invierno sin reservas (BSN-2): cazando cada día no alcanza. */
test('el invierno al día | no lo pasa casi nadie', () => {
	expect(fraccion(conCadaSemilla(10, elInvierno('al_dia')), noLoPaso)).toBeGreaterThanOrEqual(EL_INVIERNO.alDia);
}, 40 * 60_000);
