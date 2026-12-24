import { Direcciones } from '../../mapa/Direcciones';
import Mapa from '../../mapa/Mapa';
import { PosicionGlobal, obtenerLocal } from '../../mapa/Posicion';
import Tile from '../../mapa/Tile';
import type Entidad from '../../entidades/Entidad';
import { costoDePisar, puedePisar } from '../../entidades/transitabilidad';

/** Alcanza para cruzar la pantalla con desvíos. El mundo es infinito: sin un límite, un destino inalcanzable cuelga el juego. */
export const MAX_NODOS_POR_DEFECTO = 2000;

/**
 * Cuánto pesa un paso en diagonal frente a uno ortogonal: la diagonal de un tile de lado 1. Solo afecta qué camino
 * elige el A* (que prefiera la línea recta a un zigzag del mismo largo); moverse en diagonal tarda lo mismo en el juego.
 */
export const COSTO_DIAGONAL = Math.SQRT2;

export type OpcionesAStar = {
	/** Cuántos tiles revisa, como máximo, antes de darse por vencido. Por defecto, `MAX_NODOS_POR_DEFECTO`. */
	maxNodos?: number,
	/** Un filtro extra: solo pasa por los tiles que acepta (por ejemplo, los que el jugador conoce). */
	puedePasar?: (tile: Tile) => boolean,
	/** Las puertas cerradas son transitables, con un paso extra de costo: el turno de abrirlas. */
	abrePuertas?: boolean,
	/**
	 * El costo extra de pasar por un tile intransitable viniendo de `desde` (abrir una puerta, destrabarla, romperla), o
	 * `null` si no se puede (spec `specs/archivo/20-cerraduras-y-barreras.md`, IAB-2). Con `abrePuertas`, se consulta después de él.
	 */
	atravesar?: (tile: Tile, desde: PosicionGlobal) => number | null,
	/**
	 * No revisa los tiles de los chunks que todavía no se generaron (no los genera): para los caminos por lo que el
	 * jugador recuerda, que siempre está en chunks generados (MAPV-2 de `specs/archivo/33-mapa-del-mundo.md`).
	 */
	soloChunksGenerados?: boolean,
	/**
	 * Las posiciones que el camino no conoce y supone transitables, con el costo de un piso: no lee su tile (ni genera su
	 * chunk) ni pasa por `puedePasar`. El viaje del mapa del mundo cruza así los chunks descubiertos que no vio.
	 */
	supuesto?: (posicion: PosicionGlobal) => boolean,
	/**
	 * Para quién es el camino (TRA-7 de `specs/archivo/36-transitabilidad-por-actor.md`): pisa lo que `puedePisar` (un nadador, el agua
	 * profunda; un pez, solo el agua). Sin él, lo que no es `INTRANSITABLE`.
	 */
	actor?: Entidad,
};

/**
 * Camino más barato entre dos posiciones del mismo nivel, moviéndose en 8 direcciones. Cada paso cuesta el
 * `costoMovimiento` del terreno (1 si no tiene), multiplicado por `COSTO_DIAGONAL` si es en diagonal, más 1 si hay que
 * abrir una puerta o lo que diga `atravesar`.
 * Solo atraviesa tiles sin `INTRANSITABLE` (o puertas cerradas, con `abrePuertas`, o lo que `atravesar` deja pasar)
 * que además acepte `puedePasar`; ignora a los actores.
 * @returns los pasos sin incluir el origen (el primero es adyacente a él), o `null` si no hay camino,
 * si el destino es el origen o es intransitable, o si la búsqueda revisa más de `maxNodos` tiles.
 */
export function aStar(origen: PosicionGlobal, destino: PosicionGlobal, opciones: OpcionesAStar = {}): PosicionGlobal[] | null {
	const {
		maxNodos = MAX_NODOS_POR_DEFECTO, puedePasar = () => true, abrePuertas = false, atravesar, soloChunksGenerados = false, supuesto, actor,
	} = opciones;
	// El terreno efectivo: el lago helado se cruza (RNI-3 de `specs/archivo/53-renovacion-del-mundo.md`).
	const pisa = (tile: Tile): boolean => (actor ? puedePisar(actor, tile.terrenoEfectivo) : !tile.terrenoEfectivo.flags.has('INTRANSITABLE'));
	/** El costo de entrar al tile desde `desde`, o `null` si no se puede. */
	const costoDeEntrar = (posicion: PosicionGlobal, desde: PosicionGlobal): number | null => {
		const enDiagonal = posicion.x !== desde.x && posicion.y !== desde.y;
		if (supuesto?.(posicion)) return enDiagonal ? COSTO_DIAGONAL : 1;
		const local = obtenerLocal(posicion);
		if (soloChunksGenerados && !Mapa.existeChunk(local)) return null;
		const tile = Mapa.obtenerTile(local);
		if (!puedePasar(tile)) return null;
		const costo = costoDePisar(actor, tile.terrenoEfectivo) * (enDiagonal ? COSTO_DIAGONAL : 1);
		if (abrePuertas && tile.terreno.abrir) return costo + 1;
		if (pisa(tile)) return costo;
		const extra = atravesar?.(tile, desde) ?? null;
		return extra === null ? null : costo + extra;
	};
	/** El destino es intransitable si no se puede entrar desde ninguno de sus vecinos. */
	const esIntransitable = (posicion: PosicionGlobal): boolean => Direcciones.TODAS.every((direccion) => (
		costoDeEntrar(posicion, { x: posicion.x - direccion.x, y: posicion.y - direccion.y, z: posicion.z }) === null
	));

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

		const costoActual = costos.get(claveActual);
		for (const direccion of Direcciones.TODAS) {
			const vecino: PosicionGlobal = { x: actual.x + direccion.x, y: actual.y + direccion.y, z: actual.z };
			const claveVecino = clave(vecino);
			if (cerrados.has(claveVecino)) continue;
			const costoPaso = costoDeEntrar(vecino, actual);
			if (costoPaso === null) continue;
			const costoVecino = costoActual + costoPaso;
			if (costoVecino >= (costos.get(claveVecino) ?? Infinity)) continue;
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

/**
 * Distancia octil: lo que cuesta llegar con pasos ortogonales de 1 y diagonales de `COSTO_DIAGONAL`. Salvo un camino (`costoMovimiento` 0,8,
 * LPA-3 de `specs/archivo/62-locaciones-por-nivel.md`), ningún paso cuesta menos: con uno sobrestima un poco, y el camino que encuentra puede no aprovecharlo.
 * Estimar todos los pasos a 0,8 haría revisar muchos más tiles en todas las búsquedas por un caso tan raro.
 */
function distancia(a: PosicionGlobal, b: PosicionGlobal): number {
	const dx = Math.abs(a.x - b.x);
	const dy = Math.abs(a.y - b.y);
	return Math.max(dx, dy) + ((COSTO_DIAGONAL - 1) * Math.min(dx, dy));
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
