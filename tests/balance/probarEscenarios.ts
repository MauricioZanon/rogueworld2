import { usarTiempo } from '../../src/mapa/meteorologia/meteorologia';
import { usarLuzNatural } from '../../src/utils/FOV/luz';
import { simular } from './arena';
import { POLITICAS } from './BotAI';
import { claveDeEscenario, CURVAS_DE_ESCENARIOS, evaluar, PELEAS_DE_LOS_ESCENARIOS, TOLERANCIA_DE_LAS_CURVAS } from './curvas';
import { escenario, NOMBRES_DE_ESCENARIOS } from './escenarios';

/**
 * Las curvas de los escenarios (BES de `specs/archivo/64-balance-del-combate.md`) de esos niveles: entrar corriendo a una locación es morir; con cuidado, se
 * despeja. Están en dos archivos, para que Jest los corra a la vez.
 */
export function probarEscenarios(niveles: readonly number[]): void {

	afterAll(() => {
		usarLuzNatural(null);
		usarTiempo(null);
	});

	describe.each(CURVAS_DE_ESCENARIOS.filter(({ nivel }) => niveles.includes(nivel)))('$escenario, con el perfil de nivel $nivel', (curva) => {

		test.each(POLITICAS)(`${ NOMBRES_DE_ESCENARIOS[curva.escenario] } | %s`, (politica) => {
			const resumen = simular(() => escenario(curva.escenario, curva.nivel, { politica }), PELEAS_DE_LOS_ESCENARIOS, `curva ${ claveDeEscenario(curva, politica) }`);

			expect(evaluar(curva.criterios[politica], resumen, TOLERANCIA_DE_LAS_CURVAS)).toMatchObject({ cumple: true });
		});

	});

}
