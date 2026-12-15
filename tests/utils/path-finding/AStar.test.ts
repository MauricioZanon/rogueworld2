import EntidadFactory from '../../../src/entidades/EntidadFactory';
import Chunk from '../../../src/mapa/Chunk';
import Mapa from '../../../src/mapa/Mapa';
import { ChunkPos, PosicionGlobal, obtenerGlobal, obtenerLocal, toString } from '../../../src/mapa/Posicion';
import Tile from '../../../src/mapa/Tile';
import { aStar } from '../../../src/utils/path-finding/AStar';
import RNG from '../../../src/utils/RNG/RNG';

/** Los chunks subterráneos son todo pared: en `z = 1` solo es transitable lo que se excava. */
const Z = 1;

function tile(x: number, y: number, z = Z): Tile {
	return Mapa.obtenerTile(obtenerLocal({ x, y, z }));
}

function piso(x: number, y: number, z = Z): void {
	const t = tile(x, y, z);
	t.terreno = EntidadFactory.obtenerDefinicion('piso_tierra');
	t.feature = null;
	t.actor = null;
}

function pared(x: number, y: number, z = Z): void {
	tile(x, y, z).terreno = EntidadFactory.obtenerDefinicion('pared_piedra');
}

function excavarArea(x0: number, y0: number, x1: number, y1: number): void {
	for (let x = x0; x <= x1; x++) {
		for (let y = y0; y <= y1; y++) {
			piso(x, y);
		}
	}
}

function distancia(a: PosicionGlobal, b: PosicionGlobal): number {
	return Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y));
}

/** Cada paso es adyacente al anterior (empezando por el origen), transitable y del mismo nivel; el último es el destino. */
function verificarCamino(camino: PosicionGlobal[], origen: PosicionGlobal, destino: PosicionGlobal): void {
	let anterior = origen;
	for (const paso of camino) {
		expect(Number.isFinite(paso.x) && Number.isFinite(paso.y)).toBe(true);
		expect(paso.z).toBe(origen.z);
		expect(distancia(anterior, paso)).toBe(1);
		expect(tile(paso.x, paso.y, paso.z).terreno.flags.has('INTRANSITABLE')).toBe(false);
		anterior = paso;
	}
	expect(camino[camino.length - 1]).toEqual(destino);
}

beforeEach(() => {
	RNG.setSemilla('a estrella');
	Mapa.reiniciar();
});

describe('caminos encontrados', () => {

	test('área abierta de (0,0) a (5,3) | 5 pasos y el primero es adyacente al origen (ASTAR-2)', () => {
		excavarArea(-5, -5, 10, 8);
		const origen = { x: 0, y: 0, z: Z };
		const destino = { x: 5, y: 3, z: Z };

		const camino = aStar(origen, destino);

		expect(camino).toHaveLength(5);
		expect(camino[0]).not.toEqual(origen);
		verificarCamino(camino, origen, destino);
	});

	test.each([
		[7, 2],
		[-6, 4],
		[3, -8],
		[10, 10],
	])('área abierta hasta (%i,%i) | largo igual a la distancia de Chebyshev (ASTAR-3)', (x, y) => {
		excavarArea(-12, -12, 12, 12);
		const origen = { x: 0, y: 0, z: Z };
		const destino = { x, y, z: Z };

		const camino = aStar(origen, destino);

		expect(camino).toHaveLength(distancia(origen, destino));
		verificarCamino(camino, origen, destino);
	});

	test('área abierta en línea recta | no zigzaguea: todos los pasos en la misma fila', () => {
		excavarArea(-2, -2, 10, 2);
		const origen = { x: 0, y: 0, z: Z };
		const destino = { x: 8, y: 0, z: Z };

		const camino = aStar(origen, destino);

		expect(camino).toHaveLength(8);
		camino.forEach((paso) => expect(paso.y).toBe(0));
	});

	test.each([
		[7, 2],
		[-3, 8],
		[5, -5],
	])('área abierta hasta (%i,%i) | solo las diagonales necesarias (el menor de los dos desplazamientos)', (x, y) => {
		excavarArea(-10, -10, 10, 10);
		const origen = { x: 0, y: 0, z: Z };
		const destino = { x, y, z: Z };

		const camino = aStar(origen, destino);

		let anterior = origen;
		let diagonales = 0;
		for (const paso of camino) {
			if (paso.x !== anterior.x && paso.y !== anterior.y) diagonales++;
			anterior = paso;
		}
		expect(diagonales).toBe(Math.min(Math.abs(x), Math.abs(y)));
	});

	test('pared con un hueco entre origen y destino | el camino pasa por el hueco', () => {
		excavarArea(0, 0, 10, 10);
		for (let y = 0; y <= 10; y++) {
			if (y !== 8) pared(5, y);
		}
		const origen = { x: 2, y: 2, z: Z };
		const destino = { x: 8, y: 2, z: Z };

		const camino = aStar(origen, destino);

		expect(camino).toContainEqual({ x: 5, y: 8, z: Z });
		verificarCamino(camino, origen, destino);
	});

	test('cruzando chunks en coordenadas negativas | posiciones válidas', () => {
		excavarArea(-30, -30, 5, 5);
		const origen = { x: -3, y: -3, z: Z };
		const destino = { x: 3, y: 3, z: Z };

		const camino = aStar(origen, destino);

		expect(camino).toHaveLength(6);
		verificarCamino(camino, origen, destino);

		const lejos = { x: -28, y: -27, z: Z };
		const caminoLejos = aStar(destino, lejos);
		expect(caminoLejos).toHaveLength(distancia(destino, lejos));
		verificarCamino(caminoLejos, destino, lejos);
	});

});

describe('sin camino (ASTAR-1, ASTAR-4, ASTAR-5)', () => {

	test('destino igual al origen | null', () => {
		excavarArea(0, 0, 3, 3);
		expect(aStar({ x: 1, y: 1, z: Z }, { x: 1, y: 1, z: Z })).toBeNull();
	});

	test('destino intransitable | null', () => {
		excavarArea(0, 0, 3, 3);
		pared(3, 3);
		expect(aStar({ x: 1, y: 1, z: Z }, { x: 3, y: 3, z: Z })).toBeNull();
	});

	test('destino en otro nivel | null', () => {
		excavarArea(0, 0, 3, 3);
		piso(2, 2, 2);
		expect(aStar({ x: 1, y: 1, z: Z }, { x: 2, y: 2, z: 2 })).toBeNull();
	});

	test('destino encerrado por paredes en la superficie | null, generando una cantidad acotada de chunks', () => {
		const obtenerChunk = Mapa.obtenerChunk.bind(Mapa);
		const chunksPedidos = new Set<string>();
		const espia = jest.spyOn(Mapa, 'obtenerChunk').mockImplementation((posicion: ChunkPos): Chunk => {
			chunksPedidos.add(toString(posicion));
			if (chunksPedidos.size > 50) {
				// Sin este corte, una búsqueda que no termina colgaría el test en vez de fallar.
				throw new Error('aStar generó más de 50 chunks');
			}
			return obtenerChunk(posicion);
		});
		const destino = { x: 10, y: 10, z: 0 };
		piso(0, 0, 0);
		piso(destino.x, destino.y, 0);
		for (let dx = -1; dx <= 1; dx++) {
			for (let dy = -1; dy <= 1; dy++) {
				if (dx || dy) pared(destino.x + dx, destino.y + dy, 0);
			}
		}

		const camino = aStar({ x: 0, y: 0, z: 0 }, destino);

		expect(camino).toBeNull();
		expect(chunksPedidos.size).toBeLessThanOrEqual(50);
		espia.mockRestore();
	});

	test('destino alcanzable pero más lejos que el máximo de nodos | null', () => {
		excavarArea(0, 0, 30, 0);
		expect(aStar({ x: 0, y: 0, z: Z }, { x: 30, y: 0, z: Z }, { maxNodos: 10 })).toBeNull();
		expect(aStar({ x: 0, y: 0, z: Z }, { x: 30, y: 0, z: Z })).toHaveLength(30);
	});

	test('coordenadas inválidas | error que lo indica', () => {
		expect(() => aStar({ x: NaN, y: 0, z: Z }, { x: 1, y: 1, z: Z })).toThrow(/NaN/);
	});

});

describe('con un filtro de tiles (puedePasar)', () => {

	beforeEach(() => {
		RNG.setSemilla('astar filtro');
		Mapa.reiniciar();
		excavarArea(0, 0, 6, 6);
	});

	// La columna x = 3 solo se puede cruzar por abajo, en y = 6.
	const columnaCerrada = (t: Tile): boolean => obtenerGlobal(t.posicion).x !== 3 || obtenerGlobal(t.posicion).y === 6;

	test('el filtro rechaza tiles transitables | el camino los esquiva', () => {
		const origen = { x: 1, y: 1, z: Z };
		const destino = { x: 5, y: 1, z: Z };

		const camino = aStar(origen, destino, { puedePasar: columnaCerrada });

		verificarCamino(camino, origen, destino);
		camino.forEach((paso) => expect(columnaCerrada(tile(paso.x, paso.y))).toBe(true));
		expect(camino).toContainEqual({ x: 3, y: 6, z: Z });
	});

	test('el filtro rechaza el destino | null', () => {
		expect(aStar({ x: 1, y: 1, z: Z }, { x: 3, y: 1, z: Z }, { puedePasar: columnaCerrada })).toBeNull();
	});

	test('el filtro rechaza el único paso posible | null', () => {
		const cerrada = (t: Tile): boolean => obtenerGlobal(t.posicion).x !== 3;

		expect(aStar({ x: 1, y: 1, z: Z }, { x: 5, y: 1, z: Z }, { puedePasar: cerrada })).toBeNull();
	});

});

describe('con puertas (PUERTA-7)', () => {

	beforeEach(() => {
		RNG.setSemilla('astar puertas');
		Mapa.reiniciar();
		excavarArea(0, 0, 6, 4);
		// La columna x = 3 es pared, salvo una puerta cerrada en (3, 2).
		for (let y = 0; y <= 4; y++) pared(3, y);
		tile(3, 2).terreno = EntidadFactory.obtenerDefinicion('puerta_cerrada');
	});

	test('sin abrePuertas | la puerta cerrada es una pared: no hay camino', () => {
		expect(aStar({ x: 1, y: 2, z: Z }, { x: 5, y: 2, z: Z })).toBeNull();
	});

	test('con abrePuertas | el camino pasa por la puerta', () => {
		const camino = aStar({ x: 1, y: 2, z: Z }, { x: 5, y: 2, z: Z }, { abrePuertas: true });

		expect(camino).toContainEqual({ x: 3, y: 2, z: Z });
		expect(camino[camino.length - 1]).toEqual({ x: 5, y: 2, z: Z });
	});

	test('con abrePuertas y la puerta como destino | llega a la puerta', () => {
		expect(aStar({ x: 1, y: 2, z: Z }, { x: 3, y: 2, z: Z }, { abrePuertas: true })).toHaveLength(2);
	});

	test('con abrePuertas y un hueco a los mismos pasos | prefiere el hueco: abrir la puerta cuesta un turno', () => {
		piso(3, 4);

		const camino = aStar({ x: 2, y: 3, z: Z }, { x: 4, y: 3, z: Z }, { abrePuertas: true });

		expect(camino).toContainEqual({ x: 3, y: 4, z: Z });
		expect(camino).not.toContainEqual({ x: 3, y: 2, z: Z });
	});

});
