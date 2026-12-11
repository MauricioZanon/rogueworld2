import { delLadoDeLaTranca } from '../../src/entidades/acciones/puertas';
import DungeonFactory from '../../src/mapa/dungeon/DungeonFactory';
import Mapa from '../../src/mapa/Mapa';
import Tile from '../../src/mapa/Tile';
import RNG from '../../src/utils/RNG/RNG';

const PREFERENCIAS_HABITACION = { minimo: 12, maximo: 20, tamañoMinimo: 5, tamañoMaximo: 10 };

describe('DungeonFactory', () => {

	// Antes del arreglo, la escalera de subida podía quedar en la pared de la habitación de entrada, o fuera de ella.
	test.each(Array.from({ length: 30 }, (_, i) => `d${ i }`))('semilla %s | la escalera de subida queda sobre un piso, dentro de la habitación de entrada', (semilla) => {
		RNG.setSemilla(semilla);
		Mapa.reiniciar();
		const entrada = { cx: 0, cy: 0, cz: 0, tx: 12, ty: 12 };
		const factory = new DungeonFactory({ posicionEntrada: { ...entrada }, preferenciasHabitacion: PREFERENCIAS_HABITACION });

		factory.crearDungeon();

		const subida = Mapa.obtenerTile({ ...entrada, cz: 1 });
		expect(subida.feature?.flags.has('SUBIDA')).toBe(true);
		expect(subida.terreno.flags.has('PISO')).toBe(true);
		expect(factory.habitaciones[0].pisos.has(subida)).toBe(true);
		expect(factory.habitaciones[0].paredes.has(subida)).toBe(false);
		expect(Mapa.obtenerTile(entrada).feature?.flags.has('BAJADA')).toBe(true);
	});

	test('con espacio de sobra | crea entre el mínimo y el máximo de habitaciones', () => {
		RNG.setSemilla('habitaciones');
		Mapa.reiniciar();
		const factory = new DungeonFactory({ posicionEntrada: { cx: 0, cy: 0, cz: 0, tx: 12, ty: 12 }, preferenciasHabitacion: PREFERENCIAS_HABITACION });

		factory.crearDungeon();

		expect(factory.habitaciones.length).toBeGreaterThanOrEqual(PREFERENCIAS_HABITACION.minimo);
		expect(factory.habitaciones.length).toBeLessThanOrEqual(PREFERENCIAS_HABITACION.maximo);
	});

	test('con varias semillas | hay braseros en el centro de algunas habitaciones, nunca en la de entrada (LUZI-8)', () => {
		let braseros = 0;
		for (let i = 0; i < 5; i++) {
			RNG.setSemilla(`braseros${ i }`);
			Mapa.reiniciar();
			const factory = new DungeonFactory({ posicionEntrada: { cx: 0, cy: 0, cz: 0, tx: 12, ty: 12 }, preferenciasHabitacion: PREFERENCIAS_HABITACION });
			factory.crearDungeon();
			factory.braseros.forEach((tile) => {
				expect(tile.feature.id).toBe('brasero');
				expect(tile.terreno.flags.has('PISO')).toBe(true);
				expect(tile.items).toEqual([]);
				expect(factory.habitaciones[0].pisos.has(tile)).toBe(false);
			});
			braseros += factory.braseros.length;
		}

		expect(braseros).toBeGreaterThan(10);
	});

	test('con varias semillas | hay items en algunas habitaciones, sobre el piso (ITEM-11)', () => {
		let conItems = 0;
		for (let i = 0; i < 10; i++) {
			RNG.setSemilla(`items${ i }`);
			Mapa.reiniciar();
			const factory = new DungeonFactory({ posicionEntrada: { cx: 0, cy: 0, cz: 0, tx: 12, ty: 12 }, preferenciasHabitacion: PREFERENCIAS_HABITACION });
			factory.crearDungeon();
			factory.tilesConItems.forEach((tile) => {
				expect(tile.items.length).toBeGreaterThan(0);
				expect(tile.terreno.flags.has('PISO')).toBe(true);
			});
			conItems += factory.tilesConItems.length;
		}

		expect(conItems).toBeGreaterThan(10);
	});

	test.each(Array.from({ length: 10 }, (_, i) => `p${ i }`))('semilla %s | las entradas entre habitaciones son puertas cerradas, y abriéndolas se llega a todas (PUERTA-10)', (semilla) => {
		RNG.setSemilla(semilla);
		Mapa.reiniciar();
		const entrada = { cx: 0, cy: 0, cz: 0, tx: 12, ty: 12 };
		const factory = new DungeonFactory({ posicionEntrada: { ...entrada }, preferenciasHabitacion: PREFERENCIAS_HABITACION });

		factory.crearDungeon();

		expect(factory.puertas.length).toBe(factory.habitaciones.length - 1);
		factory.puertas.forEach((puerta) => expect(puerta.terreno.id).toBe('puerta_cerrada'));
		// Recorre los pisos y las puertas desde la escalera, en 4 direcciones.
		const subida = Mapa.obtenerTile({ ...entrada, cz: 1 });
		const vistos = new Set<Tile>([subida]);
		const pendientes = [subida];
		while (pendientes.length) {
			Mapa.obtenerTilesAdyacentesOrtogonales(pendientes.pop().posicion).forEach((vecino) => {
				const transitable = !vecino.terreno.flags.has('INTRANSITABLE') || vecino.terreno.abrir;
				if (!vistos.has(vecino) && transitable) {
					vistos.add(vecino);
					pendientes.push(vecino);
				}
			});
		}
		factory.habitaciones.forEach((habitacion) => {
			const interior = [...habitacion.pisos].filter((tile) => !habitacion.paredes.has(tile));
			expect(interior.some((tile) => vistos.has(tile))).toBe(true);
		});
	});


	/**
	 * Cuántas puertas hay que abrir para llegar a cada tile desde `desde` (por capas: los tiles a los que se llega
	 * abriendo k puertas), sin pasar por las puertas trabadas.
	 */
	function puertasHasta(desde: Tile): Map<Tile, number> {
		const puertas = new Map<Tile, number>([[desde, 0]]);
		let capa = [desde];
		for (let k = 0; capa.length; k++) {
			const siguiente: Tile[] = [];
			for (let j = 0; j < capa.length; j++) {
				Mapa.obtenerTilesAdyacentesOrtogonales(capa[j].posicion).forEach((vecino) => {
					if (puertas.has(vecino)) return;
					if (!vecino.terreno.flags.has('INTRANSITABLE')) {
						puertas.set(vecino, k);
						capa.push(vecino);
					} else if (vecino.terreno.abrir) {
						puertas.set(vecino, k + 1);
						siguiente.push(vecino);
					}
				});
			}
			capa = siguiente;
		}
		return puertas;
	}

	test('con varias semillas | hay atajos trabados entre habitaciones lejanas, con la tranca del lado más alejado de la entrada (BARI-5)', () => {
		let atajos = 0;
		for (let i = 0; i < 10; i++) {
			RNG.setSemilla(`atajos${ i }`);
			Mapa.reiniciar();
			const entrada = { cx: 0, cy: 0, cz: 0, tx: 12, ty: 12 };
			const factory = new DungeonFactory({ posicionEntrada: { ...entrada }, preferenciasHabitacion: PREFERENCIAS_HABITACION });
			factory.crearDungeon();
			const puertas = puertasHasta(Mapa.obtenerTile({ ...entrada, cz: 1 }));

			expect(factory.trabadas.length).toBeLessThanOrEqual(2);
			factory.trabadas.forEach((trabada) => {
				expect(trabada.terreno.tranca).toBeDefined();
				const lados = Mapa.obtenerTilesAdyacentesOrtogonales(trabada.posicion).filter((tile) => tile.terreno.flags.has('PISO'));
				expect(lados).toHaveLength(2);
				const [conTranca, sinTranca] = delLadoDeLaTranca(lados[0].posicion, trabada) ? lados : [lados[1], lados[0]];
				expect(delLadoDeLaTranca(sinTranca.posicion, trabada)).toBe(false);
				// Un atajo: sin él, entre un lado y el otro hay al menos dos puertas, y la tranca está del lado más lejano.
				expect(puertasHasta(sinTranca).get(conTranca)).toBeGreaterThanOrEqual(2);
				expect(puertas.get(conTranca)).toBeGreaterThanOrEqual(puertas.get(sinTranca));
			});
			atajos += factory.trabadas.length;
		}

		expect(atajos).toBeGreaterThan(3);
	});

});
