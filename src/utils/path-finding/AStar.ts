import { Direcciones } from '../../mapa/Direcciones';
import Mapa from '../../mapa/Mapa';
import { PosicionGlobal, obtenerLocal } from '../../mapa/Posicion';
import Tile from '../../mapa/Tile';

/** Alcanza para cruzar la pantalla con desvíos. El mundo es infinito: sin un límite, un destino inalcanzable cuelga el juego. */
export const MAX_NODOS_POR_DEFECTO = 2000;

/**
 * Camino más corto entre dos posiciones del mismo nivel, moviéndose en 8 direcciones con costo 1 por paso.
 * Solo atraviesa tiles sin `INTRANSITABLE` que además acepte `puedePasar` (por ejemplo, los que el jugador conoce);
 * ignora a los actores.
 * @returns los pasos sin incluir el origen (el primero es adyacente a él), o `null` si no hay camino,
 * si el destino es el origen o es intransitable, o si la búsqueda revisa más de `maxNodos` tiles.
 */
export function aStar(
	origen: PosicionGlobal,
	destino: PosicionGlobal,
	maxNodos = MAX_NODOS_POR_DEFECTO,
	puedePasar: (tile: Tile) => boolean = () => true
): PosicionGlobal[] | null {
	const esIntransitable = (posicion: PosicionGlobal): boolean => {
		const tile = Mapa.obtenerTile(obtenerLocal(posicion));
		return tile.terreno.flags.has('INTRANSITABLE') || !puedePasar(tile);
	};

	validar(origen, 'origen');
	validar(destino, 'destino');
	if (origen.z !== destino.z || distancia(origen, destino) === 0 || esIntransitable(destino)) {
		return null;
	}

	const abiertos = new MinHeap();
	const cerrados = new Set<string>();
	const vieneDe = new Map<string, PosicionGlobal>();
	const costos = new Map<string, number>([[clave(origen), 0]]);
	abiertos.insertar(origen, distancia(origen, destino));

	let nodosRevisados = 0;
	while (!abiertos.estaVacio()) {
		const actual = abiertos.extraerMinimo();
		const claveActual = clave(actual);
		// El heap admite duplicados: una posición ya cerrada se saltea.
		if (cerrados.has(claveActual)) continue;
		if (actual.x === destino.x && actual.y === destino.y) {
			return reconstruirCamino(vieneDe, actual);
		}
		if (++nodosRevisados > maxNodos) {
			return null;
		}
		cerrados.add(claveActual);

		const costoVecino = costos.get(claveActual) + 1;
		for (const direccion of Direcciones.TODAS) {
			const vecino: PosicionGlobal = { x: actual.x + direccion.x, y: actual.y + direccion.y, z: actual.z };
			const claveVecino = clave(vecino);
			if (cerrados.has(claveVecino) || costoVecino >= (costos.get(claveVecino) ?? Infinity)) continue;
			if (esIntransitable(vecino)) continue;
			costos.set(claveVecino, costoVecino);
			vieneDe.set(claveVecino, actual);
			abiertos.insertar(vecino, costoVecino + distancia(vecino, destino));
		}
	}

	return null;
}

function validar(posicion: PosicionGlobal, nombre: string): void {
	if (![posicion.x, posicion.y, posicion.z].every(Number.isFinite)) {
		throw new Error(`aStar: posición de ${nombre} inválida: ${JSON.stringify(posicion)} (x: ${posicion.x}, y: ${posicion.y}, z: ${posicion.z})`);
	}
}

/** Distancia de Chebyshev: con diagonales de costo 1 es la cantidad mínima de pasos, así que no sobrestima. */
function distancia(a: PosicionGlobal, b: PosicionGlobal): number {
	return Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y));
}

function clave(posicion: PosicionGlobal): string {
	return `${posicion.x},${posicion.y},${posicion.z}`;
}

/** Los pasos desde el origen (excluido) hasta `actual`. */
function reconstruirCamino(vieneDe: Map<string, PosicionGlobal>, actual: PosicionGlobal): PosicionGlobal[] {
	const camino = [actual];
	let anterior = vieneDe.get(clave(actual));
	while (anterior && vieneDe.has(clave(anterior))) {
		camino.push(anterior);
		anterior = vieneDe.get(clave(anterior));
	}
	return camino.reverse();
}

class MinHeap {
	private readonly heap: { posicion: PosicionGlobal; prioridad: number }[] = [];

	public insertar(posicion: PosicionGlobal, prioridad: number): void {
		this.heap.push({ posicion, prioridad });
		this.subir();
	}

	public extraerMinimo(): PosicionGlobal {
		const minimo = this.heap[0];
		const ultimo = this.heap.pop();
		if (this.heap.length > 0) {
			this.heap[0] = ultimo;
			this.bajar();
		}
		return minimo.posicion;
	}

	public estaVacio(): boolean {
		return this.heap.length === 0;
	}

	private subir(): void {
		let indice = this.heap.length - 1;
		const elemento = this.heap[indice];
		while (indice > 0) {
			const indicePadre = Math.floor((indice - 1) / 2);
			const padre = this.heap[indicePadre];
			if (elemento.prioridad >= padre.prioridad) break;
			this.heap[indice] = padre;
			indice = indicePadre;
		}
		this.heap[indice] = elemento;
	}

	private bajar(): void {
		let indice = 0;
		const largo = this.heap.length;
		const elemento = this.heap[0];
		while (true) {
			const izquierdo = (2 * indice) + 1;
			const derecho = (2 * indice) + 2;
			let menor = indice;
			let prioridadMenor = elemento.prioridad;

			if (izquierdo < largo && this.heap[izquierdo].prioridad < prioridadMenor) {
				menor = izquierdo;
				prioridadMenor = this.heap[izquierdo].prioridad;
			}
			if (derecho < largo && this.heap[derecho].prioridad < prioridadMenor) {
				menor = derecho;
			}
			if (menor === indice) break;
			this.heap[indice] = this.heap[menor];
			indice = menor;
		}
		this.heap[indice] = elemento;
	}
}
