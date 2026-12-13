import Definiciones from '../../src/entidades/Definiciones';
import { CAMPOS_DEL_CLIMA } from '../../src/datos/esquemas/biomas';
import { biomaDeLaZona, biomaDelChunk, biomaDelClima, biomaDelTile, MEZCLA } from '../../src/mapa/biomas/biomas';
import { climaDelRuido, climaEn, CLIMA_DEL_INICIO, pesoDelInicio, RADIO_SIN_INICIO, RADIO_TEMPLADO } from '../../src/mapa/biomas/clima';
import { RegistroDeBiomas } from '../../src/mapa/biomas/RegistroDeBiomas';
import { TAMAÑO_CHUNK } from '../../src/mapa/Chunk';
import { obtenerLocal } from '../../src/mapa/Posicion';
import RNG from '../../src/utils/RNG/RNG';

/** El clima y el bioma de cada lugar (spec `specs/archivo/biomas.md`, punto 2). */

const local = (x: number, y: number) => obtenerLocal({ x, y, z: 0 });

/** Lugares de una zona grande, lejos del inicio, cada `paso` tiles. */
function muestras(paso = 61): { x: number; y: number }[] {
	const lugares: { x: number; y: number }[] = [];
	for (let x = 5000; x < 17000; x += paso) {
		for (let y = -6000; y < 6000; y += paso) {
			lugares.push({ x, y });
		}
	}
	return lugares;
}

describe('el ruido suave (BIOC-1)', () => {

	test('el mismo lugar y canal | da lo mismo, entre 0 y 1, sin consumir el RNG', () => {
		RNG.setSemilla('clima');
		const antes = RNG.obtenerEstado();
		const primero = RNG.getRuidoSuave(1, 0.37, -2.5);

		expect(RNG.getRuidoSuave(1, 0.37, -2.5)).toBe(primero);
		expect(primero).toBeGreaterThanOrEqual(0);
		expect(primero).toBeLessThanOrEqual(1);
		expect(RNG.obtenerEstado()).toEqual(antes);
	});

	test('otro canal | otro ruido; el ruido de detalle no cambia', () => {
		RNG.setSemilla('clima');
		const detalle = RNG.getNoise(10, 20, 0);
		const canal1 = RNG.getRuidoSuave(1, 3.3, 4.4);

		expect(RNG.getRuidoSuave(2, 3.3, 4.4)).not.toBe(canal1);
		expect(RNG.getNoise(10, 20, 0)).toBe(detalle);
	});

	test('otra semilla | otro ruido', () => {
		RNG.setSemilla('clima');
		const primero = RNG.getRuidoSuave(1, 3.3, 4.4);
		RNG.setSemilla('otro clima');

		expect(RNG.getRuidoSuave(1, 3.3, 4.4)).not.toBe(primero);
	});

});

describe('el clima (BIOC-2)', () => {

	test('el mismo lugar | da lo mismo y no consume el RNG; otra semilla, otro mapa', () => {
		RNG.setSemilla('clima');
		const antes = RNG.obtenerEstado();
		const primero = climaEn(4000, -700);

		expect(climaEn(4000, -700)).toEqual(primero);
		expect(RNG.obtenerEstado()).toEqual(antes);
		RNG.setSemilla('otro clima');
		expect(climaEn(4000, -700)).not.toEqual(primero);
	});

	test.each(['clima', 'b', 7])('semilla %s, sobre una zona grande | cada campo se reparte parejo entre 0 y 1', (semilla) => {
		RNG.setSemilla(semilla);
		const lugares = muestras();

		CAMPOS_DEL_CLIMA.forEach((campo) => {
			const deciles = new Array(10).fill(0);
			lugares.forEach(({ x, y }) => {
				const valor = climaEn(x, y)[campo];
				expect(valor).toBeGreaterThanOrEqual(0);
				expect(valor).toBeLessThanOrEqual(1);
				deciles[Math.min(9, Math.floor(valor * 10))]++;
			});
			deciles.forEach((cuantos) => {
				expect(cuantos / lugares.length).toBeGreaterThan(0.05);
				expect(cuantos / lugares.length).toBeLessThan(0.15);
			});
		});
	});

	test('el peso del inicio | 1 cerca del chunk 0,0, 0 lejos, y baja en el medio', () => {
		expect(pesoDelInicio(12, 12)).toBe(1);
		expect(pesoDelInicio(12 + RADIO_TEMPLADO, 12)).toBe(1);
		expect(pesoDelInicio(12 + RADIO_SIN_INICIO, 12)).toBe(0);
		expect(pesoDelInicio(-5000, 300)).toBe(0);
		const medio = pesoDelInicio(12 + ((RADIO_TEMPLADO + RADIO_SIN_INICIO) / 2), 12);
		expect(medio).toBeGreaterThan(0);
		expect(medio).toBeLessThan(1);
		expect(RADIO_TEMPLADO).toBe(2 * TAMAÑO_CHUNK);
		expect(RADIO_SIN_INICIO).toBe(6 * TAMAÑO_CHUNK);
	});

	test('cerca del inicio | el clima es el del inicio; lejos, el del ruido', () => {
		RNG.setSemilla('clima');

		expect(climaEn(12, 12)).toEqual(CLIMA_DEL_INICIO);
		expect(climaEn(30, -20)).toEqual(CLIMA_DEL_INICIO);
		expect(climaEn(12 + RADIO_SIN_INICIO, 12)).toEqual(climaDelRuido(12 + RADIO_SIN_INICIO, 12));
		expect(climaEn(-400, 900)).toEqual(climaDelRuido(-400, 900));
	});

});

describe('el bioma de un clima (BIOC-3)', () => {

	beforeAll(() => Definiciones.recargar());

	test.each([
		['montaña', { altitud: 0.95, temperatura: 0.5, humedad: 0.5 }, 'montana'],
		['colinas', { altitud: 0.8, temperatura: 0.5, humedad: 0.95 }, 'colinas'],
		['lago', { altitud: 0.02, temperatura: 0.05, humedad: 0.5 }, 'lago'],
		['costa', { altitud: 0.08, temperatura: 0.5, humedad: 0.9 }, 'costa'],
		['tundra', { altitud: 0.5, temperatura: 0.1, humedad: 0.9 }, 'tundra'],
		['pantano', { altitud: 0.5, temperatura: 0.5, humedad: 0.9 }, 'pantano'],
		['bosque profundo: húmedo y frío', { altitud: 0.5, temperatura: 0.3, humedad: 0.9 }, 'bosque_profundo'],
		['bosque', { altitud: 0.5, temperatura: 0.5, humedad: 0.5 }, 'bosque'],
		['nada especial', { altitud: 0.5, temperatura: 0.5, humedad: 0.3 }, 'pradera'],
	])('%s | %s', (_caso, clima, bioma) => {
		expect(biomaDelClima(clima).id).toBe(bioma);
	});

	test('el clima del inicio | es una pradera, también moviéndolo lo que mueve la mezcla', () => {
		expect(biomaDelClima(CLIMA_DEL_INICIO).id).toBe('pradera');
		CAMPOS_DEL_CLIMA.forEach((campo) => {
			expect(biomaDelClima({ ...CLIMA_DEL_INICIO, [campo]: CLIMA_DEL_INICIO[campo] + MEZCLA }).id).toBe('pradera');
			expect(biomaDelClima({ ...CLIMA_DEL_INICIO, [campo]: CLIMA_DEL_INICIO[campo] - MEZCLA }).id).toBe('pradera');
		});
	});

	test('sin biomas cargados | error', () => {
		RegistroDeBiomas.cargar([]);

		expect(() => biomaDelClima(CLIMA_DEL_INICIO)).toThrow('No hay biomas cargados');
		Definiciones.recargar();
	});

});

describe('el bioma de la zona, del chunk y del tile (BIOC-4)', () => {

	beforeAll(() => Definiciones.recargar());

	test.each(['clima', 'b', 7])('semilla %s, sobre una zona grande | aparecen todos los biomas y ninguno pasa del 40 %%', (semilla) => {
		RNG.setSemilla(semilla);
		const lugares = muestras(37);
		const cuantos = new Map<string, number>();
		lugares.forEach(({ x, y }) => {
			const { id } = biomaDeLaZona(local(x, y));
			cuantos.set(id, (cuantos.get(id) ?? 0) + 1);
		});

		expect([...cuantos.keys()].sort()).toEqual(RegistroDeBiomas.todos().map(({ id }) => id).sort());
		cuantos.forEach((cantidad) => expect(cantidad / lugares.length).toBeLessThan(0.4));
	});

	test('no consumen el RNG', () => {
		RNG.setSemilla('clima');
		const antes = RNG.obtenerEstado();

		biomaDeLaZona(local(3000, 3000));
		biomaDelTile(local(3000, 3000));
		biomaDelChunk({ cx: 50, cy: -20, cz: 0 });

		expect(RNG.obtenerEstado()).toEqual(antes);
	});

	test.each(Array.from({ length: 10 }, (_, i) => `inicio${ i }`))('semilla %s | el chunk 0,0 y sus vecinos son pradera, y todos los tiles del 0,0', (semilla) => {
		RNG.setSemilla(semilla);

		for (let cx = -1; cx <= 1; cx++) {
			for (let cy = -1; cy <= 1; cy++) {
				expect(biomaDelChunk({ cx, cy, cz: 0 }).id).toBe('pradera');
			}
		}
		for (let x = 0; x < TAMAÑO_CHUNK; x++) {
			for (let y = 0; y < TAMAÑO_CHUNK; y++) {
				expect(biomaDelTile(local(x, y)).id).toBe('pradera');
			}
		}
	});

	test('el bioma del chunk | es el de la zona de su centro', () => {
		RNG.setSemilla('clima');

		expect(biomaDelChunk({ cx: 40, cy: -7, cz: 0 })).toBe(biomaDeLaZona({ cx: 40, cy: -7, cz: 0, tx: 12, ty: 12 }));
	});

	test.each(['clima', 'b'])('semilla %s | el bioma del tile casi siempre es el de la zona; si no, casi siempre el de una zona a pocos tiles', (semilla) => {
		RNG.setSemilla(semilla);
		const LADO = 300;
		const RADIO = 8;
		const X0 = 6000;
		// La zona de cada tile del cuadrado y de un borde de RADIO tiles alrededor.
		const zonas: string[][] = [];
		for (let i = 0; i < LADO + (2 * RADIO); i++) {
			zonas[i] = [];
			for (let j = 0; j < LADO + (2 * RADIO); j++) {
				zonas[i][j] = biomaDeLaZona(local(X0 - RADIO + i, j - RADIO)).id;
			}
		}
		let distintos = 0;
		let lejos = 0;
		for (let i = 0; i < LADO; i++) {
			for (let j = 0; j < LADO; j++) {
				const delTile = biomaDelTile(local(X0 + i, j)).id;
				if (delTile === zonas[i + RADIO][j + RADIO]) continue;
				distintos++;
				let cerca = false;
				for (let di = 0; di <= 2 * RADIO && !cerca; di++) {
					for (let dj = 0; dj <= 2 * RADIO && !cerca; dj++) {
						cerca = zonas[i + di][j + dj] === delTile;
					}
				}
				if (!cerca) lejos++;
			}
		}

		expect(distintos).toBeGreaterThan(0);
		expect(distintos / (LADO * LADO)).toBeLessThan(0.1);
		// Donde el clima queda cerca de un umbral en una zona grande, alguna mancha queda más lejos: son pocas.
		expect(lejos / distintos).toBeLessThan(0.1);
	});

});
