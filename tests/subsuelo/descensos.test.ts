import Acciones from '../../src/entidades/acciones/Acciones';
import { PROFUNDIDAD_MAXIMA } from '../../src/datos/esquemas/biomas';
import Actor from '../../src/entidades/Actor';
import EntidadFactory from '../../src/entidades/EntidadFactory';
import { ContextoDeFabrica } from '../../src/mapa/locaciones/contexto';
import FortalezaGoblinFactory from '../../src/mapa/fortaleza/FortalezaGoblinFactory';
import { CHANCE_DE_VARIANTE, construirRegion, Locacion, locacionDeLaRegion } from '../../src/mapa/locaciones/locaciones';
import { RegionPos } from '../../src/mapa/locaciones/regiones';
import { Direcciones } from '../../src/mapa/Direcciones';
import Mapa from '../../src/mapa/Mapa';
import MinaFactory from '../../src/mapa/mina/MinaFactory';
import { obtenerGlobal, obtenerLocal, PosicionLocal } from '../../src/mapa/Posicion';
import SalonEnanoFactory from '../../src/mapa/salonEnano/SalonEnanoFactory';
import { descensoDeLaRegion } from '../../src/mapa/subsuelo/descensos';
import Tile from '../../src/mapa/Tile';
import { EventManager } from '../../src/utils/event-manager/eventManager';
import RNG from '../../src/utils/RNG/RNG';

/** Las escaleras del subsuelo profundo (spec `specs/archivo/63-subsuelo-profundo.md`, punto 2). */

const CENTRO: PosicionLocal = { cx: 40, cy: 40, cz: 0, tx: 12, ty: 12 };
/** Cuántos tiles abiertos hacen falta para decir que un lugar da a las cavernas. */
const ABIERTO = 150;

function mundo(semilla: string): void {
	RNG.setSemilla(semilla);
	Mapa.reiniciar();
	EventManager.reiniciar();
}

function contexto(nivel: number): ContextoDeFabrica {
	return { centro: { ...CENTRO }, nivel };
}

function vecinos(tile: Tile): Tile[] {
	const { x, y, z } = obtenerGlobal(tile.posicion);
	return Direcciones.TODAS.map((d) => Mapa.obtenerTile(obtenerLocal({ x: x + d.x, y: y + d.y, z })));
}

/** Cuántos tiles se alcanzan caminando (sin puertas) desde ese, hasta `tope`. */
function alcanzables(desde: Tile, tope = ABIERTO): number {
	const vistos = new Set([desde]);
	const pendientes = [desde];
	while (pendientes.length && vistos.size < tope) {
		vecinos(pendientes.shift()).filter((vecino) => !vistos.has(vecino) && !vecino.terreno.flags.has('INTRANSITABLE')).forEach((vecino) => {
			vistos.add(vecino);
			pendientes.push(vecino);
		});
	}
	return vistos.size;
}

/** El de la misma columna, `dz` niveles más abajo. */
function debajo(tile: Tile, dz = 1): Tile {
	return Mapa.obtenerTile({ ...tile.posicion, cz: tile.posicion.cz + dz });
}

function escalerasDe(region: RegionPos, cz: number): string[] {
	const escaleras: string[] = [];
	for (let dx = 0; dx < 4; dx++) {
		for (let dy = 0; dy < 4; dy++) {
			Mapa.obtenerChunk({ cx: (region.rx * 4) - 2 + dx, cy: (region.ry * 4) - 2 + dy, cz }).obtenerTiles()
				.filter(({ feature }) => feature?.id.startsWith('chasm_')).forEach(({ feature }) => escaleras.push(feature.id));
		}
	}
	return escaleras.sort();
}

describe('las escaleras naturales (SUD-1)', () => {

	const REGIONES: RegionPos[] = [{ rx: 0, ry: 0 }, { rx: 5, ry: -3 }, { rx: -7, ry: 2 }];

	test('en el subsuelo 2 | una bajada por región; en el 5, ninguna', () => {
		['d1', 'd2'].forEach((semilla) => {
			mundo(semilla);
			REGIONES.forEach((region) => {
				expect(escalerasDe(region, 1)).toEqual([]);
				expect(escalerasDe(region, 2)).toEqual(['chasm_descent']);
				expect(escalerasDe(region, 3)).toEqual(['chasm_ascent', 'chasm_descent']);
				expect(escalerasDe(region, 4)).toEqual(['chasm_ascent', 'chasm_descent']);
				expect(escalerasDe(region, 5)).toEqual(['chasm_ascent']);
			});
		});
	});

	test('descensoDeLaRegion | dentro de su región, con la subida en el mismo tile de abajo y lugar en los dos niveles', () => {
		mundo('d3');
		for (let rx = -4; rx <= 4; rx++) {
			[2, 3, 4].forEach((cz) => {
				const posicion = descensoDeLaRegion({ rx, ry: 3 }, cz);
				const tile = Mapa.obtenerTile(posicion);

				expect(posicion.cz).toBe(cz);
				expect(Math.floor((posicion.cx + 2) / 4)).toBe(rx);
				expect(tile.feature.id).toBe('chasm_descent');
				expect(debajo(tile).feature.id).toBe('chasm_ascent');
				expect(tile.terreno.flags.has('INTRANSITABLE')).toBe(false);
				expect(alcanzables(tile, 20)).toBeGreaterThanOrEqual(9);
				expect(alcanzables(debajo(tile), 20)).toBeGreaterThanOrEqual(9);
			});
		}
	});

	test('no hay | ni en el 1 ni en el último', () => {
		expect(descensoDeLaRegion({ rx: 1, ry: 1 }, 1)).toBeNull();
		expect(descensoDeLaRegion({ rx: 1, ry: 1 }, PROFUNDIDAD_MAXIMA)).toBeNull();
	});

	test('bajar y subir por una | deja al jugador en el mismo lugar', () => {
		mundo('d4');
		const bajada = Mapa.obtenerTile(descensoDeLaRegion({ rx: 2, ry: 2 }, 3));
		const jugador = EntidadFactory.crearEntidad('player');
		bajada.actor = jugador;

		expect(Acciones.descender(jugador)).toBe(true);
		expect(jugador.posicion).toEqual(debajo(bajada).posicion);
		expect(Acciones.ascender(jugador)).toBe(true);
		expect(jugador.posicion).toEqual(bajada.posicion);
	});

});

describe('las entradas al subsuelo 2 (SUD-2)', () => {

	/** Baja a un jugador por esa escalera y comprueba que quede junto a la subida, con adónde ir. */
	function bajarPor(escalera: Tile): Actor {
		const jugador = EntidadFactory.crearEntidad('player');
		escalera.actor = jugador;
		expect(Acciones.descender(jugador)).toBe(true);
		const tile = Mapa.obtenerTile(jugador.posicion);
		expect(tile.feature.flags.has('SUBIDA')).toBe(true);
		return jugador;
	}

	test('la mina de nivel 5 | una de cada dos tiene una escalera al fondo; bajar deja al jugador en el subsuelo 2, junto a la subida', () => {
		let con = 0;
		for (let i = 0; i < 24; i++) {
			mundo(`mina ${ i }`);
			const mina = new MinaFactory(contexto(5));
			mina.construir();
			if (!mina.bajada) continue;
			con++;
			expect(mina.bajada.posicion.cz).toBe(1);
			const jugador = bajarPor(mina.bajada);
			expect(jugador.posicion.cz).toBe(2);
			expect(alcanzables(Mapa.obtenerTile(jugador.posicion))).toBeGreaterThanOrEqual(ABIERTO);
		}
		expect(con).toBeGreaterThan(5);
		expect(con).toBeLessThan(19);
	});

	test('la mina de nivel 4 | nunca', () => {
		for (let i = 0; i < 10; i++) {
			mundo(`mina ${ i }`);
			const mina = new MinaFactory(contexto(4));
			mina.construir();
			expect(mina.bajada).toBeNull();
		}
	});

	test.each([
		['el salón enano', SalonEnanoFactory], ['la fortaleza goblin', FortalezaGoblinFactory],
	] as const)('%s | su nivel más bajo, el 2, da a las cavernas', (_nombre, Fabrica) => {
		['a', 'b', 'c', 'd'].forEach((semilla) => {
			mundo(semilla);
			const fabrica = new Fabrica(contexto(6));
			fabrica.construir();

			expect(fabrica.salida.posicion.cz).toBe(2);
			expect(alcanzables(fabrica.salida, 400)).toBeGreaterThanOrEqual(400);
		});
	});

	/** Las cuevas de nivel 6 o más de varias semillas, con su semilla. */
	function cuevasLejanas(): { semilla: string, locacion: Locacion }[] {
		return ['c1', 'c2', 'c3', 'c4', 'c5', 'c6'].flatMap((semilla) => {
			RNG.setSemilla(semilla);
			const cuevas: { semilla: string, locacion: Locacion }[] = [];
			for (let rx = -20; rx <= 20; rx++) {
				for (let ry = -20; ry <= 20; ry++) {
					const locacion = locacionDeLaRegion({ rx, ry });
					if (locacion?.tipo.id === 'cave') cuevas.push({ semilla, locacion });
				}
			}
			return cuevas;
		});
	}

	test('la cueva profunda | solo desde el nivel 6, y baja al subsuelo 2', () => {
		const cuevas = cuevasLejanas();
		const profundas = cuevas.filter(({ locacion }) => locacion.variante?.id === 'deep_cave');

		expect(profundas.length).toBeGreaterThan(0);
		profundas.forEach(({ locacion }) => expect(locacion.nivel).toBeGreaterThanOrEqual(6));
		expect(cuevas.filter(({ locacion }) => locacion.variante).length / cuevas.length).toBeLessThan(CHANCE_DE_VARIANTE + 0.1);

		profundas.slice(0, 3).forEach(({ semilla, locacion }) => {
			mundo(semilla);
			construirRegion(locacion.region);
			const { cx, cy } = locacion.centro;
			const CERCA = [-4, -3, -2, -1, 0, 1, 2, 3, 4];
			const bajadas = CERCA.flatMap((dx) => CERCA.flatMap((dy) => Mapa.obtenerChunk({ cx: cx + dx, cy: cy + dy, cz: 1 }).obtenerTiles()))
				.filter(({ feature }) => feature?.flags.has('BAJADA'));

			expect(bajadas).toHaveLength(1);
			expect(alcanzables(Mapa.obtenerTile(bajarPor(bajadas[0]).posicion))).toBeGreaterThanOrEqual(ABIERTO);
		});
	});

});
