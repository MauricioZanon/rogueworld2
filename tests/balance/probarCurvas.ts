import { usarTiempo } from '../../src/mapa/meteorologia/meteorologia';
import { usarLuzNatural } from '../../src/utils/FOV/luz';
import { simular } from './arena';
import { POLITICAS } from './BotAI';
import { claveDeCurva, CURVAS, evaluar, peleaDeLaCurva, PELEAS_DE_LAS_CURVAS, TOLERANCIA_DE_LAS_CURVAS } from './curvas';

/**
 * Los tests de las curvas objetivo de esos niveles: cada fila de `CURVAS` con cada bot, `PELEAS_DE_LAS_CURVAS` peleas y una tolerancia de
 * `TOLERANCIA_DE_LAS_CURVAS`. Los llaman `curvas.test.ts` y `curvasAltas.test.ts`, en dos archivos para que Jest los corra a la vez.
 */
export function probarCurvas(niveles: readonly number[]): void {

	afterAll(() => {
		usarLuzNatural(null);
		usarTiempo(null);
	});

	describe.each(niveles)('el perfil de nivel %i', (nivel) => {
		CURVAS.forEach((curva) => POLITICAS.forEach((politica) => {
			const armar = peleaDeLaCurva(curva, nivel, politica);
			// Sin pelea, el contenido no la tiene (el nivel 8 no tiene uno siguiente): no es un test que falte.
			if (!armar || !curva.criterios[politica].length) return;
			test(`${ curva.nombre }, ${ politica }`, () => {
				const resumen = simular(armar, PELEAS_DE_LAS_CURVAS, `curva ${ claveDeCurva(nivel, curva, politica) }`);

				const evaluacion = evaluar(curva.criterios[politica], resumen, TOLERANCIA_DE_LAS_CURVAS);
				// Entera, para que el error muestre lo que se midió.
				expect(evaluacion).toEqual({ ...evaluacion, cumple: true });
			});
		}));
	});

}
