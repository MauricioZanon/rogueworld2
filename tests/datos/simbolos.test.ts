import Definiciones from '../../src/entidades/Definiciones';
import { Tipo } from '../../src/entidades/Tipos';

describe('símbolos del mapa', () => {

	test('ninguna feature usa el símbolo de un terreno', () => {
		const todas = Definiciones.todas();
		const deTerrenos = new Set(todas.filter(({ tipo }) => tipo === Tipo.TERRENO).map(({ renderComp }) => renderComp.simbolo));
		const repetidas = todas
			.filter(({ tipo, renderComp }) => tipo === Tipo.FEATURE && deTerrenos.has(renderComp.simbolo))
			.map(({ id, renderComp }) => `${ id }: ${ renderComp.simbolo }`);

		expect(deTerrenos.size).toBeGreaterThan(0);
		expect(repetidas).toEqual([]);
	});

});
