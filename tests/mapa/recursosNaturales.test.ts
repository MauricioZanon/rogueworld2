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

/** Los recursos del mundo (spec `specs/archivo/17-herramientas-y-recoleccion.md`, punto 3). */

/**
 * Cuántos tiles de cada terreno y de cada feature genera la semilla en un cuadrado de `lado` tiles en ese nivel desde
 * (`x0`, `y0`). En la superficie, solo los de la pradera (`specs/archivo/29-biomas.md`): es la superficie de antes de los biomas.
 */
function contar(z: number, lado: number, x0 = 0, y0 = 0): { terrenos: Map<string, number>; features: Map<string, number>; items: Map<string, number>; pastoOriginal: number } {
	const terrenos = new Map<string, number>();
	const features = new Map<string, number>();
	const items = new Map<string, number>();
	let pastoOriginal = 0;
	for (let x = x0; x < x0 + lado; x++) {
		for (let y = y0; y < y0 + lado; y++) {
			if (z === 0 && biomaDelTile(obtenerLocal({ x, y, z })).id !== 'meadow') continue;
			const { terreno, feature, item } = contenidoNatural(obtenerLocal({ x, y, z }));
			terrenos.set(terreno.id, (terrenos.get(terreno.id) ?? 0) + 1);
			if (feature) features.set(feature.id, (features.get(feature.id) ?? 0) + 1);
			if (item) items.set(item.id, (items.get(item.id) ?? 0) + 1);
			if (terreno.id === 'grass_floor' || terreno.id === 'tree') pastoOriginal++;
		}
	}
	return { terrenos, features, items, pastoOriginal };
}

function entre(valor: number, minimo: number, maximo: number): void {
	expect(valor).toBeGreaterThanOrEqual(minimo);
	expect(valor).toBeLessThanOrEqual(maximo);
}

function idsDe(tile: Tile): string {
	return `${ tile.terreno.id }|${ tile.feature?.id ?? '' }|${ tile.items.map((item) => `${ item.id } ${ item.idInstancia } ${ item.cantidad }`).join() }`;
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
		const { terrenos, features, items, pastoOriginal } = contar(0, 300, -150, -150);
		const tierra = terrenos.get('dirt_floor') ?? 0;

		expect(pastoOriginal).toBeGreaterThan(1000);
		expect(tierra).toBeGreaterThan(500);
		entre((terrenos.get('tree') ?? 0) / pastoOriginal, 0.02, 0.04);
		entre((features.get('berry_bush') ?? 0) / pastoOriginal, 0.006, 0.014);
		entre((items.get('branch') ?? 0) / pastoOriginal, 0.006, 0.014);
		// La milenrama (HERI-7 de `specs/archivo/19-heridas-y-enfermedades.md`).
		entre((features.get('yarrow_plant') ?? 0) / pastoOriginal, 0.006, 0.014);
		entre((features.get('loose_stones') ?? 0) / tierra, 0.015, 0.045);
		expect(features.get('berry_bush')).toBeGreaterThan(0);
		expect(items.get('branch')).toBeGreaterThan(0);
		expect(features.get('loose_stones')).toBeGreaterThan(0);
	});

	test('en la pradera | las features y las ramas solo en el pasto y en la tierra', () => {
		RNG.setSemilla('recursos');
		for (let x = 0; x < 100; x++) {
			for (let y = 0; y < 100; y++) {
				if (biomaDelTile(obtenerLocal({ x, y, z: 0 })).id !== 'meadow') continue;
				const { terreno, feature, item } = contenidoNatural(obtenerLocal({ x, y, z: 0 }));
				if (item) {
					expect(item.id).toBe('branch');
					expect(terreno.id).toBe('grass_floor');
					entre(item.cantidad, 1, 3);
				}
				if (feature?.id === 'loose_stones') expect(terreno.id).toBe('dirt_floor');
				if (['berry_bush', 'yarrow_plant'].includes(feature?.id)) expect(terreno.id).toBe('grass_floor');
			}
		}
	});

	test('bajo tierra | vetas de hierro en las paredes, sin features', () => {
		RNG.setSemilla('recursos');
		const { terrenos, features } = contar(1, 200);
		const vetas = terrenos.get('iron_vein') ?? 0;
		const paredes = (terrenos.get('stone_wall') ?? 0) + (terrenos.get('dirt_wall') ?? 0) + vetas;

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
				if (contenidoNatural(posicion).terreno.id === 'iron_vein') vetasEnPiedra++;
			}
		}

		expect(piedra).toBeGreaterThan(100);
		entre(vetasEnPiedra / piedra, 0.02, 0.1);
	});

	test('el árbol | bloquea el paso pero no la vista', () => {
		const arbol = EntidadFactory.obtenerDefinicion('tree');

		expect(arbol.flags.has('INTRANSITABLE')).toBe(true);
		expect(arbol.flags.has('OPACO')).toBe(false);
	});

	test('las cuevas, el dungeon y la cripta | excavan una veta como cualquier pared', () => {
		const tile = Mapa.obtenerTile({ cx: 0, cy: 0, cz: 1, tx: 3, ty: 3 });
		tile.terreno = EntidadFactory.obtenerDefinicion('iron_vein');

		excavar(tile);

		expect(tile.terreno.id).toBe('stone_floor');
	});

});

describe('el claro inicial (BSI-1 de `specs/archivo/65-balance-de-supervivencia.md`)', () => {

	/** Los terrenos y las features que da el bioma de la pradera, con el piso de lo que se despejó. */
	const DE_LA_PRADERA = ['grass_floor', 'dirt_floor', 'stone_floor'];

	test.each(['semilla 1', 'semilla 2', 42])('%s | es un claro de la pradera: sin herramientas, cofre ni muestrario', (semilla) => {
		RNG.setSemilla(semilla);
		const jugador: Entidad = EntidadFactory.crearEntidad('player');
		crearMundoInicial(jugador);

		const claro: Tile[] = [];
		for (let tx = 5; tx <= 24; tx++) {
			for (let ty = 8; ty <= 15; ty++) {
				claro.push(Mapa.obtenerTile({ cx: 0, cy: 0, cz: 0, tx, ty }));
			}
		}
		claro.forEach((tile) => {
			expect(tile.estaLibre(jugador) || tile.actor === jugador).toBe(true);
			expect(tile.items.every(({ id }) => id === 'branch')).toBe(true);
			expect(tile.feature?.id).not.toBe('wooden_chest');
			expect(DE_LA_PRADERA).toContain(tile.terreno.id);
		});
		const items = claro.flatMap((tile) => tile.items.map((item) => item.id));
		expect(items).not.toContain('axe');
		expect(items).not.toContain('pickaxe');
	});

});
