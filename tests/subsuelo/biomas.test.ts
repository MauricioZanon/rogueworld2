import Acciones from '../../src/entidades/acciones/Acciones';
import Actor from '../../src/entidades/Actor';
import { Efectos } from '../../src/entidades/efectos/Efectos';
import EntidadFactory from '../../src/entidades/EntidadFactory';
import { calorCercano } from '../../src/entidades/temperatura/temperatura';
import { puedePisar } from '../../src/entidades/transitabilidad';
import { biomaDelChunk, biomaDelSubsuelo, biomaDelTile } from '../../src/mapa/biomas/biomas';
import { RegistroDeBiomas } from '../../src/mapa/biomas/RegistroDeBiomas';
import { contenidoNatural } from '../../src/mapa/builder/ChunkFactory';
import Mapa from '../../src/mapa/Mapa';
import { TEMPERATURA_BAJO_TIERRA, temperaturaDelAire } from '../../src/mapa/meteorologia/meteorologia';
import { obtenerLocal } from '../../src/mapa/Posicion';
import { IdEntidad } from '../../src/types/types';
import { EventManager } from '../../src/utils/event-manager/eventManager';
import { estaIluminado, luzNatural } from '../../src/utils/FOV/luz';
import RNG from '../../src/utils/RNG/RNG';
import { Tiempo } from '../../src/utils/tiempo/Tiempo';
import { actorEn, excavarArea, tile } from '../entidades/AI-states/mapaDePrueba';

/** Los biomas del subsuelo (spec `specs/archivo/63-subsuelo-profundo.md`, punto 1). */

function definicion(id: string): ReturnType<typeof EntidadFactory.obtenerDefinicion> {
	return EntidadFactory.obtenerDefinicion(id as IdEntidad);
}

const SEMILLAS = ['s1', 's2', 's3'];

/** Los biomas de una muestra de chunks de ese nivel, con un chunk de cada uno. */
function biomasDelNivel(cz: number, radio = 60): Map<string, { cx: number, cy: number, cz: number }> {
	const vistos = new Map<string, { cx: number, cy: number, cz: number }>();
	for (let cx = -radio; cx <= radio; cx += 2) {
		for (let cy = -radio; cy <= radio; cy += 2) {
			const { id } = biomaDelChunk({ cx, cy, cz });
			if (!vistos.has(id)) vistos.set(id, { cx, cy, cz });
		}
	}
	return vistos;
}

beforeEach(() => {
	RNG.setSemilla('subsuelo');
	Mapa.reiniciar();
	EventManager.reiniciar();
	Tiempo.reiniciar();
});

describe('la elección (SUB-1)', () => {

	test('los del subsuelo | no están entre los de la superficie', () => {
		expect(RegistroDeBiomas.delSubsuelo().map(({ id }) => id)).toEqual(['upper_caves', 'underground_lake', 'chasms', 'fungal_caverns']);
		expect(RegistroDeBiomas.todos().filter(({ subsuelo }) => subsuelo)).toEqual([]);
	});

	test.each([
		[1, ['upper_caves']],
		[2, ['fungal_caverns', 'underground_lake']],
		[3, ['chasms', 'fungal_caverns', 'underground_lake']],
		[4, ['chasms', 'fungal_caverns', 'underground_lake']],
		[5, ['chasms', 'underground_lake']],
	])('subsuelo %i | %j, en distintas zonas', (cz, esperados) => {
		SEMILLAS.forEach((semilla) => {
			RNG.setSemilla(semilla);
			expect([...biomasDelNivel(cz).keys()].sort()).toEqual(esperados);
		});
	});

	test('el bioma del tile y el de la zona | el mismo: abajo no se mezclan', () => {
		for (let x = 0; x < 400; x += 7) {
			const posicion = obtenerLocal({ x, y: x * 2, z: 3 });
			expect(biomaDelTile(posicion)).toBe(biomaDelSubsuelo(posicion));
		}
	});

});

describe('el terreno (SUB-2)', () => {

	test.each(SEMILLAS)('semilla %s | el subsuelo 1 es igual al de antes de que hubiera biomas', (semilla) => {
		RNG.setSemilla(semilla);
		const distintos: string[] = [];
		for (let x = -200; x < 200; x++) {
			for (let y = -100; y < 100; y++) {
				const azar = RNG.getAleatorioDePosicion(x, y, 1, 1);
				const pared = RNG.getNoise(x, y, 1) > 210 ? 'stone_wall' : 'dirt_wall';
				const antes = azar < (pared === 'stone_wall' ? 0.05 : 0.005) ? 'iron_vein' : pared;
				const { terreno, feature, item } = contenidoNatural(obtenerLocal({ x, y, z: 1 }));
				if (terreno.id !== antes || feature || item) distintos.push(`${ x },${ y }: ${ terreno.id } en lugar de ${ antes }`);
			}
		}

		expect(distintos).toEqual([]);
	});

	test.each([
		['fungal_caverns', ['moss_floor', 'giant_mushroom', 'glowing_mushroom_column', 'dirt_wall', 'stone_wall']],
		['underground_lake', ['deep_water', 'shallow_water', 'stone_floor', 'stone_wall']],
		['chasms', ['hot_rock_floor', 'magma', 'stone_wall']],
	] as [string, string[]][])('%s | tiene su terreno', (bioma, terrenos) => {
		const chunk = biomasDelNivel(3).get(bioma);
		const ids = new Set<string>();
		for (let dx = -2; dx <= 2; dx++) {
			for (let dy = -2; dy <= 2; dy++) {
				const vecino = { ...chunk, cx: chunk.cx + dx, cy: chunk.cy + dy };
				if (biomaDelChunk(vecino).id !== bioma) continue;
				Mapa.obtenerChunk(vecino).obtenerTiles().forEach((uno) => ids.add(uno.terreno.id));
			}
		}

		expect([...ids]).toEqual(expect.arrayContaining(terrenos));
	});

	test('generar el subsuelo | sale de la semilla y no consume el RNG', () => {
		const generar = (): string => {
			Mapa.reiniciar();
			return [2, 3, 4, 5].map((cz) => Mapa.obtenerChunk({ cx: 7, cy: -3, cz }).obtenerTiles().map(({ terreno, feature }) => `${ terreno.id }${ feature?.id ?? '' }`).join()).join();
		};
		const primero = generar();
		RNG.setSemilla('subsuelo');
		const esperado = RNG.getRandom();
		RNG.setSemilla('subsuelo');

		expect(generar()).toBe(primero);
		expect(RNG.getRandom()).toBe(esperado);
	});

});

describe('la temperatura (SUB-4)', () => {

	test('en las grietas | 35 °C, en cualquier fecha; en lo demás, 12', () => {
		const biomas = biomasDelNivel(3);
		const alla = { ...biomas.get('chasms'), tx: 12, ty: 12 };
		expect(biomaDelSubsuelo(alla).id).toBe('chasms');

		[0, 120, 270].forEach((dias) => {
			Tiempo.reiniciar();
			Tiempo.avanzar(dias, 'day');
			expect(temperaturaDelAire(alla)).toBe(35);
			expect(temperaturaDelAire({ ...biomas.get('fungal_caverns'), tx: 12, ty: 12 })).toBe(TEMPERATURA_BAJO_TIERRA);
			expect(temperaturaDelAire({ cx: 0, cy: 0, cz: 1, tx: 12, ty: 12 })).toBe(TEMPERATURA_BAJO_TIERRA);
		});
	});

});

describe('el magma y los hongos que brillan (SUB-3)', () => {

	let jugador: Actor;

	beforeEach(() => {
		excavarArea(0, 0, 20, 20, 3);
		jugador = actorEn('player', 10, 10, 3);
	});

	function ponerTerreno(id: string, x: number, y: number): void {
		tile(x, y, 3).terreno = definicion(id);
	}

	test('pisar el magma | quema', () => {
		ponerTerreno('magma', 11, 10);
		EventManager.agregar(jugador);
		EventManager.avanzar();
		const antes = jugador.statsComp.salud.actual;
		let ardia = false;

		EventManager.accionDelJugador((actor) => {
			const paso = Acciones.avanzar(actor, tile(10, 10, 3), tile(11, 10, 3));
			ardia = Efectos.tiene(actor, 'burning');
			return paso;
		});
		EventManager.avanzar();

		expect(jugador.posicion).toEqual(tile(11, 10, 3).posicion);
		expect(ardia).toBe(true);
		expect(jugador.statsComp.salud.actual).toBeLessThan(antes);
	});

	test('las criaturas | no lo pisan', () => {
		expect(puedePisar(definicion('goblin'), definicion('magma'))).toBe(false);
	});

	test('da luz a 3 tiles y calor a 2; el resto está a oscuras', () => {
		expect(luzNatural(3)).toBe(0);
		expect(estaIluminado(tile(5, 5, 3))).toBe(false);
		expect(calorCercano(jugador)).toBe(0);

		ponerTerreno('magma', 5, 5);
		ponerTerreno('magma', 11, 11);

		expect(estaIluminado(tile(7, 5, 3))).toBe(true);
		expect(estaIluminado(tile(5, 14, 3))).toBe(false);
		expect(calorCercano(jugador)).toBeGreaterThan(0);
	});

	test('el magma que se enfría o el chunk que se descarga | dejan de iluminar', () => {
		ponerTerreno('magma', 5, 5);
		ponerTerreno('stone_floor', 5, 5);

		expect(estaIluminado(tile(5, 6, 3))).toBe(false);
	});

	test('una columna luminosa | se ve alrededor; no se pasa', () => {
		ponerTerreno('glowing_mushroom_column', 5, 5);

		expect(estaIluminado(tile(5, 6, 3))).toBe(true);
		expect(estaIluminado(tile(5, 9, 3))).toBe(false);
		expect(puedePisar(jugador, tile(5, 5, 3).terreno)).toBe(false);
	});

});
