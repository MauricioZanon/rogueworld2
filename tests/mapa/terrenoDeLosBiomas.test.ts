import Definiciones from '../../src/entidades/Definiciones';
import { biomaDelTile } from '../../src/mapa/biomas/biomas';
import { contenidoNatural } from '../../src/mapa/builder/ChunkFactory';
import { obtenerLocal } from '../../src/mapa/Posicion';
import RNG from '../../src/utils/RNG/RNG';

/** El terreno y los recursos de cada bioma (spec `specs/archivo/biomas.md`, punto 3). */

type Conteo = { tiles: number; terrenos: Map<string, number>; features: Map<string, number> };

/** Cuántos tiles de cada terreno y de cada feature genera la semilla en cada bioma, en una zona grande lejos del inicio. */
function contarPorBioma(semilla: string): Map<string, Conteo> {
	RNG.setSemilla(semilla);
	const porBioma = new Map<string, Conteo>();
	for (let x = 3000; x < 9000; x += 7) {
		for (let y = -3000; y < 3000; y += 7) {
			const posicion = obtenerLocal({ x, y, z: 0 });
			const bioma = biomaDelTile(posicion).id;
			const { terreno, feature } = contenidoNatural(posicion);
			const conteo = porBioma.get(bioma) ?? { tiles: 0, terrenos: new Map(), features: new Map() };
			conteo.tiles++;
			conteo.terrenos.set(terreno.id, (conteo.terrenos.get(terreno.id) ?? 0) + 1);
			if (feature) conteo.features.set(feature.id, (conteo.features.get(feature.id) ?? 0) + 1);
			porBioma.set(bioma, conteo);
		}
	}
	return porBioma;
}

function fraccion(conteo: Conteo, terreno: string): number {
	return (conteo.terrenos.get(terreno) ?? 0) / conteo.tiles;
}

describe('el terreno de cada bioma (BIOT-1)', () => {

	let porBioma: Map<string, Conteo>;

	beforeAll(() => {
		Definiciones.recargar();
		porBioma = contarPorBioma('terrenos');
	});

	test('en una zona grande | aparecen los nueve biomas', () => {
		expect([...porBioma.keys()].sort()).toEqual(['bosque', 'bosque_profundo', 'colinas', 'costa', 'lago', 'montana', 'pantano', 'pradera', 'tundra']);
	});

	test('el bosque | tiene muchos más árboles que la pradera', () => {
		expect(fraccion(porBioma.get('bosque'), 'arbol')).toBeGreaterThan(3 * fraccion(porBioma.get('pradera'), 'arbol'));
	});

	test('el bosque profundo | tiene árboles viejos, que tapan la vista', () => {
		expect(fraccion(porBioma.get('bosque_profundo'), 'arbol_viejo')).toBeGreaterThan(0.05);
	});

	test('el lago | casi todo es agua profunda', () => {
		expect(fraccion(porBioma.get('lago'), 'agua_profunda')).toBeGreaterThan(0.7);
	});

	test('la tundra | casi todo es nieve, con pinos', () => {
		const tundra = porBioma.get('tundra');
		expect(fraccion(tundra, 'piso_nieve')).toBeGreaterThan(0.8);
		expect(fraccion(tundra, 'pino')).toBeGreaterThan(0.02);
	});

	test('la montaña | más de la mitad es pared de piedra, con vetas de hierro', () => {
		const montana = porBioma.get('montana');
		expect(fraccion(montana, 'pared_piedra')).toBeGreaterThan(0.5);
		expect(fraccion(montana, 'veta_hierro')).toBeGreaterThan(0.01);
	});

	test('el pantano | barro, agua poco profunda y juncos', () => {
		const pantano = porBioma.get('pantano');
		expect(fraccion(pantano, 'piso_barro')).toBeGreaterThan(0.2);
		expect(fraccion(pantano, 'agua_poco_profunda')).toBeGreaterThan(0.2);
		expect(pantano.features.get('juncos')).toBeGreaterThan(0);
	});

	test('la costa | arena y agua poco profunda', () => {
		const costa = porBioma.get('costa');
		expect(fraccion(costa, 'piso_arena')).toBeGreaterThan(0.3);
		expect(fraccion(costa, 'agua_poco_profunda')).toBeGreaterThan(0.1);
	});

	test('cada terreno y cada feature de un tile | es una capa o un recurso de su bioma', () => {
		RNG.setSemilla('terrenos');
		for (let x = 3000; x < 9000; x += 13) {
			for (let y = -3000; y < 3000; y += 13) {
				const posicion = obtenerLocal({ x, y, z: 0 });
				const bioma = biomaDelTile(posicion);
				const { terreno, feature } = contenidoNatural(posicion);
				const capas = bioma.terreno.capas.map(({ id }) => id);
				const recursos = Object.values(bioma.recursos ?? {}).flat();
				expect([...capas, ...recursos.map((recurso) => recurso.terreno)]).toContain(terreno.id);
				if (feature) {
					// Una feature queda sobre el terreno de su capa.
					expect(capas).toContain(terreno.id);
					expect((bioma.recursos[terreno.id] ?? []).map((recurso) => recurso.feature)).toContain(feature.id);
				}
			}
		}
	});

});
