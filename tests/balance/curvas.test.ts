import Definiciones from '../../src/entidades/Definiciones';
import EntidadRepository from '../../src/entidades/EntidadRepository';
import { simular } from './arena';
import { evaluar, peleaDeLaCurva, PELEAS_DE_LAS_CURVAS, TOLERANCIA_DE_LAS_CURVAS, UN_ENEMIGO_TIPICO } from './curvas';
import { probarCurvas } from './probarCurvas';

/**
 * Las curvas objetivo (HBC de `specs/archivo/48-herramientas-de-balance.md`), de los niveles 1 a 4; los otros, en `curvasAltas.test.ts`. Van en el
 * proyecto `balance` de Jest (`npm run test:balance`), no en `npm test`: tardan más. Las criaturas, la fauna y los personajes armados están en
 * `curvasDeCriaturas.test.ts`; los escenarios, en `curvasDeEscenarios.test.ts`.
 */
probarCurvas([1, 2, 3, 4]);

describe('las curvas defienden el balance', () => {

	/** Las definiciones con el golpe de ese actor (el natural y el de sus armas) multiplicado. */
	function conElDañoMultiplicado(id: string, factor: number): void {
		const original = EntidadRepository.obtenerDefiniciones.bind(EntidadRepository);
		jest.spyOn(EntidadRepository, 'obtenerDefiniciones').mockImplementation(() => {
			const cargadas = original();
			const { definiciones } = cargadas;
			const actor = definiciones.find((definicion) => definicion.id === id);
			const armas = definiciones.filter((definicion) => actor.inventarioComp?.equipoInicial?.includes(definicion.id) && definicion.armaComp);
			const multiplicado = ({ min, max }: { min: number, max: number }): { min: number, max: number } => ({ min: min * factor, max: max * factor });
			if (actor.combateComp?.dañoDesarmado) actor.combateComp.dañoDesarmado = multiplicado(actor.combateComp.dañoDesarmado);
			armas.forEach((arma) => {
				arma.armaComp.daño = multiplicado(arma.armaComp.daño);
			});
			return cargadas;
		});
		Definiciones.recargar();
	}

	afterEach(() => {
		jest.restoreAllMocks();
		Definiciones.recargar();
	});

	test.each([['goblin', 1], ['bear', 3]] as const)('%s con el doble de daño | hace fallar la curva del temerario contra uno de nivel %i', (id, nivel) => {
		const armar = peleaDeLaCurva(UN_ENEMIGO_TIPICO, nivel, 'temerario');
		conElDañoMultiplicado(id, 2);

		expect(evaluar(UN_ENEMIGO_TIPICO.criterios.temerario, simular(armar, PELEAS_DE_LAS_CURVAS, 'doble'), TOLERANCIA_DE_LAS_CURVAS).cumple).toBe(false);
	});

});
