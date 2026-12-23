import type Entidad from '../entidades/Entidad';
import { tileCargado, versionDelTerreno } from './chunksCargados';
import { Direcciones, ESTE, NORTE, OESTE, SUR } from './Direcciones';
import { aplicarDireccion, PosicionLocal } from './Posicion';
import type Tile from './Tile';

/**
 * Los techos y las habitaciones (spec `specs/archivo/56-refugio-y-base.md`, punto 1), sin estado: el techo es del terreno (el flag `TECHADO`). Solo
 * miran los chunks cargados (`tileCargado`): nunca generan uno, porque el tiempo que hace se consulta también mientras se genera.
 */

/** Hasta cuántos tiles tiene una habitación que conserva el calor (TCH-6). */
export const TAMAÑO_MAXIMO_DE_HABITACION = 64;
/** A cuántos tiles, como mucho, está lo que sostiene un techo (TCH-2). */
export const DISTANCIA_DEL_APOYO = 3;

const CARDINALES = [NORTE, SUR, ESTE, OESTE];

/** Si el tile está techado (TCH-2): su terreno tiene el flag `TECHADO`, o es del subsuelo. */
export function estaTechado(tile: Tile): boolean {
	return tile.posicion.cz > 0 || !!tile.terreno?.flags.has('TECHADO');
}

/** Si la posición está techada, sin cargar su chunk: en la superficie, un tile sin cargar cuenta como a la intemperie. */
export function bajoTecho(posicion: PosicionLocal): boolean {
	if (posicion.cz > 0) return true;
	const tile = tileCargado(posicion);
	return !!tile && estaTechado(tile);
}

/** Si el terreno es un muro: no deja pasar ni ver, y no es una puerta (`ESTRECHO`). Una reja no lo es. */
export function esMuro(terreno: Entidad | null | undefined): boolean {
	return !!terreno && terreno.flags.has('INTRANSITABLE') && terreno.flags.has('OPACO') && !terreno.flags.has('ESTRECHO');
}

/** Si algo sostiene un techo en el tile (TCH-2): un muro o un tile techado a `DISTANCIA_DEL_APOYO` o menos en alguna dirección cardinal. */
export function tieneApoyo(tile: Tile): boolean {
	return CARDINALES.some((direccion) => {
		let posicion: PosicionLocal = tile.posicion;
		for (let i = 0; i < DISTANCIA_DEL_APOYO; i++) {
			posicion = aplicarDireccion(posicion, direccion);
			const otro = tileCargado(posicion);
			if (otro && (esMuro(otro.terreno) || estaTechado(otro))) return true;
		}
		return false;
	});
}

/** Si el tile tiene un muro pegado, no en diagonal (MUR-2). */
export function juntoAUnMuro(tile: Tile): boolean {
	return CARDINALES.some((direccion) => esMuro(tileCargado(aplicarDireccion(tile.posicion, direccion))?.terreno));
}

/** Una habitación (TCH-6): sus tiles y si está cerrada. Si no lo está, `tiles` son los que se llegaron a recorrer. */
export type Habitacion = { readonly tiles: ReadonlySet<Tile>, readonly cerrada: boolean };

/** La habitación de cada tile, con la versión del terreno con que se calculó. */
const cache: { version: number, habitaciones: Map<Tile, Habitacion> } = { version: -1, habitaciones: new Map() };

/** Un piso techado: lo que forma una habitación. Una puerta abierta no: es la salida. */
function esDeHabitacion(tile: Tile): boolean {
	return !!tile.terreno && !tile.terreno.flags.has('INTRANSITABLE') && !tile.terreno.cerrar && estaTechado(tile);
}

/** Si el terreno tapa del todo: un muro o una puerta cerrada. Lo demás (una reja, el agua, el pasto) es una abertura. */
function tapa(terreno: Entidad | null | undefined): boolean {
	return !!terreno && terreno.flags.has('INTRANSITABLE') && terreno.flags.has('OPACO');
}

/**
 * La habitación del tile (TCH-6): los tiles techados y transitables conectados a él, en las ocho direcciones, o `null` si no es uno de esos.
 * Está cerrada si todo lo que la rodea la tapa (muros y puertas cerradas) y tiene `TAMAÑO_MAXIMO_DE_HABITACION` tiles o menos. Se
 * guarda hasta que cambia un terreno.
 */
export function habitacionDe(tile: Tile): Habitacion | null {
	if (!esDeHabitacion(tile)) return null;
	if (cache.version !== versionDelTerreno()) {
		cache.version = versionDelTerreno();
		cache.habitaciones.clear();
	}
	const conocida = cache.habitaciones.get(tile);
	if (conocida) return conocida;
	const habitacion = recorrer(tile);
	// Todos los recorridos están conectados: es la misma habitación.
	habitacion.tiles.forEach((uno) => cache.habitaciones.set(uno, habitacion));
	return habitacion;
}

function recorrer(desde: Tile): Habitacion {
	const tiles = new Set([desde]);
	// Un `Set` recorre también lo que se le agrega mientras tanto.
	for (const tile of tiles) {
		for (const direccion of Direcciones.TODAS) {
			const vecino = tileCargado(aplicarDireccion(tile.posicion, direccion));
			if (vecino && (tiles.has(vecino) || tapa(vecino.terreno))) continue;
			if (!vecino || !esDeHabitacion(vecino) || tiles.size >= TAMAÑO_MAXIMO_DE_HABITACION) return { tiles, cerrada: false };
			tiles.add(vecino);
		}
	}
	return { tiles, cerrada: true };
}
