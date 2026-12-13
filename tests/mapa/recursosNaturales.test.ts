import EntidadFactory from '../../src/entidades/EntidadFactory';
import Entidad from '../../src/entidades/Entidad';
import { biomaDelTile } from '../../src/mapa/biomas/biomas';
import { CANAL_DE_RECURSOS, contenidoNatural, crearChunk } from '../../src/mapa/builder/ChunkFactory';
import { crearMundoInicial } from '../../src/mapa/builder/WorldBuilder';
import { TAMAÑO_CHUNK } from '../../src/mapa/Chunk';
import { excavar } from '../../src/mapa/cueva/Excavador';
import Mapa from '../../src/mapa/Mapa';
import { obtenerLocal } from '../../src/mapa/Posicion';
import Tile from '../../src/mapa/Tile';
import { EventManager } from '../../src/utils/event-manager/eventManager';
import RNG from '../../src/utils/RNG/RNG';

/** Los recursos del mundo (spec `specs/archivo/herramientas-y-recoleccion.md`, punto 3). */

/**
 * Cuántos tiles de cada terreno y de cada feature genera la semilla en un cuadrado de `lado` tiles en ese nivel desde
 * (`x0`, `y0`). En la superficie, solo los de la pradera (`specs/archivo/biomas.md`): es la superficie de antes de los biomas.
 */
function contar(z: number, lado: number, x0 = 0, y0 = 0): { terrenos: Map<string, number>; features: Map<string, number>; pastoOriginal: number } {
	const terrenos = new Map<string, number>();
	const features = new Map<string, number>();
	let pastoOriginal = 0;
	for (let x = x0; x < x0 + lado; x++) {
		for (let y = y0; y < y0 + lado; y++) {
			if (z === 0 && biomaDelTile(obtenerLocal({ x, y, z })).id !== 'pradera') continue;
			const { terreno, feature } = contenidoNatural(obtenerLocal({ x, y, z }));
			terrenos.set(terreno.id, (terrenos.get(terreno.id) ?? 0) + 1);
			if (feature) features.set(feature.id, (features.get(feature.id) ?? 0) + 1);
			if (terreno.id === 'piso_pasto' || terreno.id === 'arbol') pastoOriginal++;
		}
	}
	return { terrenos, features, pastoOriginal };
}

function entre(valor: number, minimo: number, maximo: number): void {
	expect(valor).toBeGreaterThanOrEqual(minimo);
	expect(valor).toBeLessThanOrEqual(maximo);
}

function idsDe(tile: Tile): string {
	return `${ tile.terreno.id }|${ tile.feature?.id ?? '' }`;
}

beforeEach(() => {
	EventManager.reiniciar();
	Mapa.reiniciar();
});

describe('el azar por posición (RECG-1)', () => {

	test('con el canal 0 | da lo mismo que sin canal', () => {
		RNG.setSemilla('canales');

		expect(RNG.getAleatorioDePosicion(3, -7, 1, 0)).toBe(RNG.getAleatorioDePosicion(3, -7, 1));
	});

	test('con otro canal | da valores distintos', () => {
		RNG.setSemilla('canales');

		expect(RNG.getAleatorioDePosicion(3, -7, 1, CANAL_DE_RECURSOS)).not.toBe(RNG.getAleatorioDePosicion(3, -7, 1));
	});

});

describe('los recursos al generar (RECG-2)', () => {

	test('generar un chunk | no consume números del RNG', () => {
		RNG.setSemilla('recursos');
		const antes = RNG.obtenerEstado();

		crearChunk({ cx: 2, cy: -1, cz: 0 });
		crearChunk({ cx: 0, cy: 0, cz: 1 });

		expect(RNG.obtenerEstado()).toEqual(antes);
	});

	test('el mismo chunk generado en otro orden | tiene los mismos recursos en el mismo lugar', () => {
		RNG.setSemilla('recursos');
		crearChunk({ cx: 5, cy: 5, cz: 0 });
		const primero = crearChunk({ cx: 1, cy: 0, cz: 0 });
		RNG.setSemilla('recursos');
		const segundo = crearChunk({ cx: 1, cy: 0, cz: 0 });

		for (let tx = 0; tx < TAMAÑO_CHUNK; tx++) {
			for (let ty = 0; ty < TAMAÑO_CHUNK; ty++) {
				expect(idsDe(segundo.obtenerTile({ tx, ty }))).toBe(idsDe(primero.obtenerTile({ tx, ty })));
			}
		}
	});

	test('en la pradera | árboles, arbustos y ramas en el pasto, y piedras en la tierra, en sus proporciones', () => {
		RNG.setSemilla('recursos');
		const { terrenos, features, pastoOriginal } = contar(0, 300, -150, -150);
		const tierra = terrenos.get('piso_tierra') ?? 0;

		expect(pastoOriginal).toBeGreaterThan(1000);
		expect(tierra).toBeGreaterThan(500);
		entre((terrenos.get('arbol') ?? 0) / pastoOriginal, 0.05, 0.07);
		entre((features.get('arbusto_bayas') ?? 0) / pastoOriginal, 0.006, 0.014);
		entre((features.get('ramas_caidas') ?? 0) / pastoOriginal, 0.006, 0.014);
		// La milenrama (HERI-7 de `specs/archivo/heridas-y-enfermedades.md`).
		entre((features.get('planta_milenrama') ?? 0) / pastoOriginal, 0.006, 0.014);
		entre((features.get('piedras_sueltas') ?? 0) / tierra, 0.015, 0.045);
		expect(features.get('arbusto_bayas')).toBeGreaterThan(0);
		expect(features.get('ramas_caidas')).toBeGreaterThan(0);
		expect(features.get('piedras_sueltas')).toBeGreaterThan(0);
	});

	test('en la pradera | las features solo en el pasto y en la tierra', () => {
		RNG.setSemilla('recursos');
		for (let x = 0; x < 100; x++) {
			for (let y = 0; y < 100; y++) {
				if (biomaDelTile(obtenerLocal({ x, y, z: 0 })).id !== 'pradera') continue;
				const { terreno, feature } = contenidoNatural(obtenerLocal({ x, y, z: 0 }));
				if (feature?.id === 'piedras_sueltas') expect(terreno.id).toBe('piso_tierra');
				if (['arbusto_bayas', 'ramas_caidas', 'planta_milenrama'].includes(feature?.id)) expect(terreno.id).toBe('piso_pasto');
			}
		}
	});

	test('bajo tierra | vetas de hierro en las paredes, sin features', () => {
		RNG.setSemilla('recursos');
		const { terrenos, features } = contar(1, 200);
		const vetas = terrenos.get('veta_hierro') ?? 0;
		const paredes = (terrenos.get('pared_piedra') ?? 0) + (terrenos.get('pared_tierra') ?? 0) + vetas;

		// Casi todo es tierra: el 0,5 %, con un poco más por la piedra.
		entre(vetas / paredes, 0.004, 0.008);
		expect(features.size).toBe(0);
	});

	test('en la pared de piedra | más vetas que en la de tierra', () => {
		RNG.setSemilla('recursos');
		let piedra = 0;
		let vetasEnPiedra = 0;
		for (let x = 0; x < 400; x++) {
			for (let y = 0; y < 400; y++) {
				const posicion = obtenerLocal({ x, y, z: 1 });
				if (RNG.getNoise(x, y, 1) <= 210) continue;
				piedra++;
				if (contenidoNatural(posicion).terreno.id === 'veta_hierro') vetasEnPiedra++;
			}
		}

		expect(piedra).toBeGreaterThan(100);
		entre(vetasEnPiedra / piedra, 0.02, 0.1);
	});

	test('el árbol | bloquea el paso pero no la vista', () => {
		const arbol = EntidadFactory.obtenerDefinicion('arbol');

		expect(arbol.flags.has('INTRANSITABLE')).toBe(true);
		expect(arbol.flags.has('OPACO')).toBe(false);
	});

	test('las cuevas, el dungeon y la cripta | excavan una veta como cualquier pared', () => {
		const tile = Mapa.obtenerTile({ cx: 0, cy: 0, cz: 1, tx: 3, ty: 3 });
		tile.terreno = EntidadFactory.obtenerDefinicion('veta_hierro');

		excavar(tile);

		expect(tile.terreno.id).toBe('piso_piedra');
	});

});

describe('el claro inicial (RECG-4)', () => {

	/** Lo que hay en el claro inicial (de (8,10) a (17,13) del chunk 0,0). */
	function delClaro(): Tile[] {
		const tiles: Tile[] = [];
		for (let tx = 8; tx <= 17; tx++) {
			for (let ty = 10; ty <= 13; ty++) {
				tiles.push(Mapa.obtenerTile({ cx: 0, cy: 0, cz: 0, tx, ty }));
			}
		}
		return tiles;
	}

	test.each(['semilla 1', 'semilla 2', 42])('%s | hay un hacha, un pico y los cuatro recursos sueltos', (semilla) => {
		RNG.setSemilla(semilla);
		const jugador: Entidad = EntidadFactory.crearEntidad('jugador');
		crearMundoInicial(jugador);
		const claro = delClaro();

		const items = claro.flatMap((tile) => tile.items.map((item) => item.id));
		expect(items).toContain('hacha');
		expect(items).toContain('pico');
		const features = claro.map((tile) => tile.feature?.id);
		expect(features).toContain('arbusto_bayas');
		expect(features).toContain('ramas_caidas');
		expect(features).toContain('piedras_sueltas');
		expect(features).toContain('planta_milenrama');
	});

});
