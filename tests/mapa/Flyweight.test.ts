import EntidadFactory from '../../src/entidades/EntidadFactory';
import Chunk, { TAMAÑO_CHUNK } from '../../src/mapa/Chunk';
import { crearChunk } from '../../src/mapa/builder/ChunkFactory';
import { excavar } from '../../src/mapa/cueva/Excavador';
import Mapa from '../../src/mapa/Mapa';
import Tile from '../../src/mapa/Tile';
import { mezclarColores, VARIACION_MAXIMA_FONDO } from '../../src/utils/colores/colores';
import RNG from '../../src/utils/RNG/RNG';

function coloresDe(chunk: Chunk): string[] {
	const colores: string[] = [];
	for (let tx = 0; tx < TAMAÑO_CHUNK; tx++) {
		for (let ty = 0; ty < TAMAÑO_CHUNK; ty++) {
			colores.push(chunk.obtenerTile({ tx, ty }).colorFondo);
		}
	}
	return colores;
}

/** El color que corresponde al terreno del tile con su variación: la del tile, dentro del rango permitido. */
function esperarColorDentroDelRango(tile: Tile): void {
	const { colorFondo, colorSimbolo } = tile.terreno.renderComp;
	expect(tile.variacionFondo).toBeGreaterThanOrEqual(0);
	expect(tile.variacionFondo).toBeLessThan(VARIACION_MAXIMA_FONDO);
	expect(tile.colorFondo).toBe(mezclarColores(colorFondo, colorSimbolo, tile.variacionFondo));
}

beforeEach(() => {
	RNG.setSemilla('flyweight');
	Mapa.reiniciar();
});

describe('terrenos y features compartidos', () => {

	test('dos tiles de piso_tierra | tienen la misma definición', () => {
		const primero = new Tile({ cx: 0, cy: 0, cz: 1, tx: 1, ty: 1 });
		const segundo = new Tile({ cx: 0, cy: 0, cz: 1, tx: 2, ty: 1 });
		primero.terreno = EntidadFactory.obtenerDefinicion('piso_tierra');
		segundo.terreno = EntidadFactory.obtenerDefinicion('piso_tierra');

		expect(primero.terreno).toBe(segundo.terreno);
	});

	test('un chunk generado | sus tiles comparten las definiciones', () => {
		const chunk = crearChunk({ cx: 0, cy: 0, cz: 1 });
		const definiciones = new Set<unknown>();
		for (let tx = 0; tx < TAMAÑO_CHUNK; tx++) {
			for (let ty = 0; ty < TAMAÑO_CHUNK; ty++) {
				definiciones.add(chunk.obtenerTile({ tx, ty }).terreno);
			}
		}

		// En el subsuelo solo hay pared de tierra, de piedra y vetas de hierro.
		expect(definiciones.size).toBeLessThanOrEqual(3);
	});

	test('las features | también se comparten', () => {
		expect(EntidadFactory.obtenerDefinicion('escalera_bajada')).toBe(EntidadFactory.obtenerDefinicion('escalera_bajada'));
	});

	test('crearEntidad con un terreno o una feature | error: se usa la definición compartida', () => {
		expect(() => EntidadFactory.crearEntidad('piso_tierra')).toThrow(/obtenerDefinicion/);
		expect(() => EntidadFactory.crearEntidad('escalera_subida')).toThrow(/obtenerDefinicion/);
	});

	test('obtenerDefinicion con un id inexistente | error que lo nombra', () => {
		expect(() => EntidadFactory.obtenerDefinicion('no_existe' as 'goblin')).toThrow('Entidad desconocida: no_existe');
	});

	test('los actores | siguen siendo instancias propias', () => {
		const primero = EntidadFactory.crearEntidad('goblin');
		const segundo = EntidadFactory.crearEntidad('goblin');

		expect(primero).not.toBe(segundo);
		expect(primero.statsComp).not.toBe(segundo.statsComp);
	});

});

describe('definiciones inmutables', () => {

	test('modificar los flags de un terreno | TypeError', () => {
		const tile = new Tile({ cx: 0, cy: 0, cz: 1, tx: 1, ty: 1 });
		tile.terreno = EntidadFactory.obtenerDefinicion('pared_piedra');

		expect(() => tile.terreno.flags.add('PISO')).toThrow(TypeError);
		expect(() => tile.terreno.flags.delete('OPACO')).toThrow(TypeError);
		expect(() => tile.terreno.flags.clear()).toThrow(TypeError);
		expect(tile.terreno.flags.has('OPACO')).toBe(true);
		expect(tile.terreno.flags.has('PISO')).toBe(false);
	});

	test('modificar el símbolo de un terreno | TypeError', () => {
		const tile = new Tile({ cx: 0, cy: 0, cz: 1, tx: 1, ty: 1 });
		tile.terreno = EntidadFactory.obtenerDefinicion('pared_piedra');

		expect(() => {
			tile.terreno.renderComp.simbolo = 'X';
		}).toThrow(TypeError);
		expect(EntidadFactory.obtenerDefinicion('pared_piedra').renderComp.simbolo).toBe('#');
	});

	test('modificar una definición de actor | TypeError, y las instancias modifican solo su estado', () => {
		const definicion = EntidadFactory.obtenerDefinicion('goblin');
		const goblin = EntidadFactory.crearEntidad('goblin');

		expect(() => {
			definicion.statsComp.base.STR = 99;
		}).toThrow(TypeError);
		goblin.statsComp.salud.actual = 1;
		expect(goblin.statsComp.salud.actual).toBe(1);
		expect(EntidadFactory.crearEntidad('goblin').statsComp.salud.actual).toBe(10);
	});

});

describe('variación del color de fondo', () => {

	test('con la misma semilla | el color de fondo de cada tile no depende del orden en que se generan los chunks', () => {
		RNG.setSemilla('orden');
		const a1 = coloresDe(crearChunk({ cx: 0, cy: 0, cz: 0 }));
		RNG.getRandom();
		const b1 = coloresDe(crearChunk({ cx: 3, cy: -2, cz: 1 }));

		RNG.setSemilla('orden');
		const b2 = coloresDe(crearChunk({ cx: 3, cy: -2, cz: 1 }));
		const a2 = coloresDe(crearChunk({ cx: 0, cy: 0, cz: 0 }));

		expect(a2).toEqual(a1);
		expect(b2).toEqual(b1);
	});

	test('un chunk | los colores varían entre tiles y están dentro del rango', () => {
		const chunk = crearChunk({ cx: 0, cy: 0, cz: 0 });

		expect(new Set(coloresDe(chunk)).size).toBeGreaterThan(1);
		esperarColorDentroDelRango(chunk.obtenerTile({ tx: 4, ty: 7 }));
	});

	test('generar un chunk | no consume números aleatorios', () => {
		RNG.setSemilla('consumo');
		const esperado = RNG.getRandom();
		RNG.setSemilla('consumo');
		crearChunk({ cx: 0, cy: 0, cz: 0 });
		crearChunk({ cx: 0, cy: 0, cz: 1 });

		expect(RNG.getRandom()).toBe(esperado);
	});

	test('excavar una pared_tierra | el tile queda con la definición piso_tierra y el color del piso con su variación', () => {
		const tile = new Tile({ cx: 0, cy: 0, cz: 1, tx: 3, ty: 3 });
		tile.terreno = EntidadFactory.obtenerDefinicion('pared_tierra');
		const colorPared = tile.colorFondo;

		excavar(tile);

		expect(tile.terreno).toBe(EntidadFactory.obtenerDefinicion('piso_tierra'));
		expect(tile.colorFondo).not.toBe(colorPared);
		esperarColorDentroDelRango(tile);
	});

});
