import { Direccion, ESTE, NORTE, OESTE, SUR } from '../Direcciones';
import Mapa from '../Mapa';
import { obtenerGlobal } from '../Posicion';
import Tile from '../Tile';

/**
 * Lo que deja una fábrica que admite variantes (spec `specs/archivo/47-variantes-de-locaciones.md`, VARE-1), para que los cambios trabajen igual
 * sobre una cueva, un dungeon, una mina o una cripta. Todo es del subsuelo.
 */
export type Estructura = Readonly<{
	/** El tile de la escalera de subida. */
	subida: Tile,
	/** Los pisos, en el orden en que se excavaron. */
	pisos: readonly Tile[],
	/** Las puertas que se abren sin nada: no los atajos trabados. */
	puertas: readonly Tile[],
	/** El tile del objetivo o, si no tiene, el piso más alejado de la subida. */
	fondo: Tile,
}>;

/** Ninguna barrera de una variante está a estos tiles o menos de la subida, ni aparece ahí un habitante (VARB-1). */
export const DISTANCIA_LIBRE = 6;
/** Qué parte de los pisos se alcanza desde la subida sin pasar por nada que puso la variante, como mínimo (VARB-1). */
export const PARTE_LIBRE = 0.4;
/** Qué parte de los pisos deja un paso del otro lado al taparse: menos no importa, más es casi toda la locación (VARE-5). */
const PARTE_CORTADA = { min: 0.05, max: 0.4 };
/** Un rastrillo se levanta con su palanca: cuenta como un paso abierto (VARE-2). */
const RASTRILLO = 'portcullis';

/** Los tiles de una estructura con sus vecinos, por índice: los recorridos se repiten cientos de veces por locación. */
type Grafo = { nodos: readonly Tile[], indices: ReadonlyMap<Tile, number>, vecinos: readonly (readonly number[])[], cantidadDePisos: number };

const grafos = new WeakMap<Estructura, Grafo>();

/** Los pisos van primero: un índice menor que `cantidadDePisos` es un piso. */
function grafoDe(estructura: Estructura): Grafo {
	const conocido = grafos.get(estructura);
	if (conocido) return conocido;
	const grafo = armarGrafo(estructura.pisos, estructura.puertas);
	grafos.set(estructura, grafo);
	return grafo;
}

function armarGrafo(pisos: readonly Tile[], puertas: readonly Tile[]): Grafo {
	const nodos = [...new Set([...pisos, ...puertas])];
	const indices = new Map(nodos.map((tile, i) => [tile, i]));
	const vecinos = nodos.map((tile) => Mapa.obtenerTilesAdyacentes(tile.posicion)
		.map((vecino) => indices.get(vecino)).filter((i) => i !== undefined));
	return { nodos, indices, vecinos, cantidadDePisos: pisos.length };
}

/** Se pasa caminando, abriendo una puerta o levantando un rastrillo. */
function seCruza({ terreno }: Tile): boolean {
	return !terreno.flags.has('INTRANSITABLE') || Boolean(terreno.abrir) || terreno.id === RASTRILLO;
}

/** A cuántos pasos está cada nodo de ese, por los que `pasa` (0: no se pasa), o -1; y el orden en que se llega a ellos. */
function recorrer({ nodos, vecinos }: Grafo, desde: number, pasa: Uint8Array): { pasos: Int32Array, orden: number[] } {
	const pasos = new Int32Array(nodos.length).fill(-1);
	const orden = [desde];
	pasos[desde] = 0;
	for (let i = 0; i < orden.length; i++) {
		const actual = orden[i];
		for (const vecino of vecinos[actual]) {
			if (pasos[vecino] >= 0 || !pasa[vecino]) continue;
			pasos[vecino] = pasos[actual] + 1;
			orden.push(vecino);
		}
	}
	return { pasos, orden };
}

function cruzables({ nodos }: Grafo, bloqueados?: ReadonlySet<Tile>): Uint8Array {
	return Uint8Array.from(nodos, (tile) => (seCruza(tile) && !bloqueados?.has(tile) ? 1 : 0));
}

/** La estructura con esos pisos y, sin `fondo`, el más alejado de la subida caminando (a igual distancia, el último). */
export function armarEstructura({ subida, pisos, puertas = [], fondo }: {
	subida: Tile, pisos: Iterable<Tile>, puertas?: readonly Tile[], fondo?: Tile | null,
}): Estructura {
	// Lo que la fábrica tapó (un derrumbe) no es un piso; un rastrillo sí: se levanta.
	const lista = [...new Set([subida, ...pisos])].filter(seCruza);
	if (fondo) return { subida, pisos: lista, puertas, fondo };
	const grafo = armarGrafo(lista, puertas);
	const { orden } = recorrer(grafo, 0, cruzables(grafo));
	const alcanzados = orden.filter((i) => i < lista.length);
	const estructura: Estructura = { subida, pisos: lista, puertas, fondo: lista[alcanzados[alcanzados.length - 1]] };
	grafos.set(estructura, grafo);
	return estructura;
}

/** A cuántos tiles está de la subida, en x e y (Chebyshev). */
export function distanciaALaSubida({ subida }: Estructura, tile: Tile): number {
	const a = obtenerGlobal(subida.posicion);
	const b = obtenerGlobal(tile.posicion);
	return Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y));
}

/** Los pisos y las puertas que tocan a ese tile. */
export function vecinosDe(estructura: Estructura, tile: Tile): Tile[] {
	const { nodos, indices, vecinos } = grafoDe(estructura);
	return vecinos[indices.get(tile)].map((i) => nodos[i]);
}

/**
 * Los pisos y las puertas a los que se llega desde la subida en 8 direcciones, abriendo puertas y levantando rastrillos, sin pasar por
 * derrumbes, zarzas, agua profunda ni atajos trabados, ni por `bloqueados` (VARE-2).
 */
export function alcanzablesDesde(estructura: Estructura, bloqueados?: ReadonlySet<Tile>): Set<Tile> {
	const grafo = grafoDe(estructura);
	const { orden } = recorrer(grafo, grafo.indices.get(estructura.subida), cruzables(grafo, bloqueados));
	return new Set(orden.map((i) => grafo.nodos[i]));
}

/** Si, con esos tiles tapados, desde la subida se llega a la `PARTE_LIBRE` de los pisos. */
export function quedaSuficienteLibre(estructura: Estructura, bloqueados: ReadonlySet<Tile>): boolean {
	const grafo = grafoDe(estructura);
	const { orden } = recorrer(grafo, grafo.indices.get(estructura.subida), cruzables(grafo, bloqueados));
	return orden.filter((i) => i < grafo.cantidadDePisos).length >= PARTE_LIBRE * grafo.cantidadDePisos;
}

/** Los pisos y las puertas, del más cercano al más lejano de ese tile caminando, sin importar qué haya en el medio. */
export function porCercania(estructura: Estructura, desde: Tile): Tile[] {
	const grafo = grafoDe(estructura);
	const { orden } = recorrer(grafo, grafo.indices.get(desde), new Uint8Array(grafo.nodos.length).fill(1));
	return orden.map((i) => grafo.nodos[i]);
}

/** Los tiles que tapan un paso (uno, salvo en una garganta) y lo que queda del otro lado al taparlos. */
export type Corte = { tiles: readonly Tile[], delOtroLado: ReadonlySet<Tile> };

/**
 * Los pasos de la estructura (VARE-5): un piso o una puerta sin feature, items ni actor, a más de `DISTANCIA_LIBRE` de la subida, que al
 * taparse deja entre el 5 % y el 40 % de los pisos del otro lado. Cuenta lo que ya cortó la variante. Con más `ancho`, las gargantas: una
 * fila o una columna de tantos tiles entre dos paredes.
 */
export function cortesPosibles(estructura: Estructura, ancho = 1): Corte[] {
	const grafo = grafoDe(estructura);
	const subida = grafo.indices.get(estructura.subida);
	const pasa = cruzables(grafo);
	const { orden } = recorrer(grafo, subida, pasa);
	const puertas = new Set(estructura.puertas);
	const seTapa = (i: number): boolean => {
		const tile = grafo.nodos[i];
		return !tile.feature && !tile.items.length && !tile.actor && distanciaALaSubida(estructura, tile) > DISTANCIA_LIBRE
			&& (!tile.terreno.flags.has('INTRANSITABLE') || puertas.has(tile));
	};
	const candidatos = ancho === 1 ? orden.map((i) => [i]) : gargantas(grafo, orden, ancho);
	const cortes: Corte[] = [];
	candidatos.filter((tapados) => tapados.every(seTapa)).forEach((tapados) => {
		tapados.forEach((i) => {
			pasa[i] = 0;
		});
		const { pasos } = recorrer(grafo, subida, pasa);
		tapados.forEach((i) => {
			pasa[i] = 1;
		});
		const delOtroLado = orden.filter((otro) => pasos[otro] < 0 && !tapados.includes(otro));
		const parte = delOtroLado.filter((otro) => otro < grafo.cantidadDePisos).length / grafo.cantidadDePisos;
		if (parte < PARTE_CORTADA.min || parte > PARTE_CORTADA.max) return;
		cortes.push({ tiles: tapados.map((i) => grafo.nodos[i]), delOtroLado: new Set(delOtroLado.map((otro) => grafo.nodos[otro])) });
	});
	return cortes;
}

/** Las filas y las columnas de exactamente `ancho` tiles alcanzables seguidos. */
function gargantas({ nodos, indices }: Grafo, alcanzables: readonly number[], ancho: number): number[][] {
	const alcanzable = new Set(alcanzables);
	const encontradas: number[][] = [];
	[[OESTE, ESTE], [NORTE, SUR]].forEach(([atras, adelante]) => {
		const siguiente = (i: number, direccion: Direccion): number | undefined => {
			const otro = indices.get(Mapa.obtenerTile(nodos[i].posicion, direccion));
			return alcanzable.has(otro) ? otro : undefined;
		};
		alcanzables.filter((i) => siguiente(i, atras) === undefined).forEach((primero) => {
			const fila = [primero];
			for (let i = siguiente(primero, adelante); i !== undefined && fila.length <= ancho; i = siguiente(i, adelante)) fila.push(i);
			if (fila.length === ancho) encontradas.push(fila);
		});
	});
	return encontradas;
}

export function pasosQueCortan(estructura: Estructura): Tile[] {
	return cortesPosibles(estructura).map(({ tiles }) => tiles[0]);
}
