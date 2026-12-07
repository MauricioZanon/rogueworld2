import { Direccion } from './Direcciones';
import { TAMAÑO_CHUNK } from './Chunk';

/**
 * Las coordenadas del chunk dentro del world map
 */
export type ChunkPos = {cx: number, cy: number, cz: number};

/**
 * Las coordenadas del tile dentro del chunk
 */
export type TilePos = {tx: number, ty: number};

/**
 * Las coordenadas del chunk y las coordenadas del tile dentro del mismo
 */
export type PosicionLocal = ChunkPos & TilePos;

/**
 * Las coordenadas del tile relativo al world map
 */
export type PosicionGlobal = {x: number, y: number, z: number}

export function toString (posicion: ChunkPos): string {
	return posicion.cx + '-' + posicion.cy + '-' + posicion.cz;
}

export function sonIguales(a: PosicionLocal, b: PosicionLocal): boolean {
	return a.cx === b.cx && a.cy === b.cy && a.cz === b.cz && a.tx === b.tx && a.ty === b.ty;
}

/** Distancia de Chebyshev (la cantidad de pasos, con diagonales); `Infinity` si están en distinto nivel. */
export function distanciaEntre(a: PosicionLocal, b: PosicionLocal): number {
	const globalA = obtenerGlobal(a);
	const globalB = obtenerGlobal(b);
	if (globalA.z !== globalB.z) return Infinity;
	return Math.max(Math.abs(globalA.x - globalB.x), Math.abs(globalA.y - globalB.y));
}

export function aplicarDireccion (posicion: PosicionLocal, direccion: Direccion): PosicionLocal {
	const resultado: PosicionLocal = { ...posicion };
	resultado.tx += direccion.x;
	resultado.ty += direccion.y;
	corregirX(resultado);
	corregirY(resultado);
	return resultado;
}

export function modificarTx (posicion: PosicionLocal, delta: number): void {
	posicion.tx += delta;
	corregirX(posicion);
}

export function modificarTy (posicion: PosicionLocal, delta: number): void {
	posicion.ty += delta;
	corregirY(posicion);
}

/**
 * Separa una coordenada (en tiles, relativa a algún chunk) en cuántos chunks hay que moverse y el tile dentro del chunk.
 * Vale para cualquier desborde, también de varios chunks hacia los negativos, y nunca devuelve `-0`.
 */
function separarEnChunkYTile (coordenada: number): { chunk: number, tile: number } {
	return {
		chunk: Math.floor(coordenada / TAMAÑO_CHUNK),
		tile: (((coordenada % TAMAÑO_CHUNK) + TAMAÑO_CHUNK) % TAMAÑO_CHUNK) || 0,
	};
}

function corregirX (posicion: PosicionLocal): void {
	const { chunk, tile } = separarEnChunkYTile(posicion.tx);
	posicion.cx += chunk;
	posicion.tx = tile;
}

function corregirY (posicion: PosicionLocal): void {
	const { chunk, tile } = separarEnChunkYTile(posicion.ty);
	posicion.cy += chunk;
	posicion.ty = tile;
}

export function obtenerGlobal(pos: PosicionLocal): PosicionGlobal {
	const {cx, cy, cz, tx, ty} = pos;
	return {
		x: (cx * TAMAÑO_CHUNK) + tx,
		y: (cy * TAMAÑO_CHUNK) + ty,
		z: cz,
	};
}

export function obtenerLocal(globalPos: PosicionGlobal): PosicionLocal {
	const {x, y, z} = globalPos;
	const enX = separarEnChunkYTile(x);
	const enY = separarEnChunkYTile(y);
	return { tx: enX.tile, ty: enY.tile, cx: enX.chunk, cy: enY.chunk, cz: z };
}