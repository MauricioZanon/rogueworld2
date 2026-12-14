import { obtenerGlobal } from '../../mapa/Posicion';
import Tile from '../../mapa/Tile';
import { Tiempo } from '../../utils/tiempo/Tiempo';
import { caminoConocido } from '../acciones/accionesPosibles';
import type Entidad from '../Entidad';
import { puedePisar } from '../transitabilidad';

/**
 * El camino de un viaje del mapa del mundo (spec `specs/archivo/mapa-del-mundo.md`, MAPV-2 a MAPV-4) y por qué no se puede ir a un tile. Aparte de
 * `viaje.ts` porque la actividad `viajar` lo usa y no puede importar las locaciones (un ciclo con el `EventManager`).
 */

/** Hasta cuántos tiles revisa el camino de un viaje: los recordados alcanzan para varios chunks con rodeos. */
export const MAX_NODOS_DE_VIAJE = 40_000;

export const NO_ESTUVO = 'You haven\'t been there.';
export const YA_ESTA = 'You are already there.';
export const OTRO_NIVEL = 'That\'s on another level.';
export const SIN_LUGAR = 'You haven\'t seen anywhere to stand there.';
export const SIN_CAMINO = 'You don\'t know a way there.';

/** El último camino calculado por actor: el viaje lo pide al elegir el destino, al empezar y en el primer paso. */
const calculados = new WeakMap<Entidad, { clave: string, camino: Tile[] | null }>();

/**
 * El camino del viaje hasta el tile (el del clic, `caminoConocido`, con `MAX_NODOS_DE_VIAJE`), sin pisar los tiles que
 * acepta `evitar` (salvo el destino), o `null`. Sin `evitar`, recuerda el último por actor mientras no cambien su posición,
 * su memoria ni el reloj. Devuelve una copia: quien la recibe la puede consumir.
 */
export function caminoDelViaje(actor: Entidad, destino: Tile, evitar?: (tile: Tile) => boolean): Tile[] | null {
	if (evitar) return caminoConocido(actor, destino, MAX_NODOS_DE_VIAJE, evitar);
	const { x, y, z } = obtenerGlobal(actor.posicion);
	const destinoGlobal = obtenerGlobal(destino.posicion);
	const clave = [x, y, z, destinoGlobal.x, destinoGlobal.y, destinoGlobal.z, actor.visionComp?.memoria?.size, Tiempo.obtenerTranscurrido()].join('|');
	let calculado = calculados.get(actor);
	if (calculado?.clave !== clave) {
		calculado = { clave, camino: caminoConocido(actor, destino, MAX_NODOS_DE_VIAJE) };
		calculados.set(actor, calculado);
	}
	return calculado.camino ? [...calculado.camino] : null;
}

/**
 * Por qué el actor no puede viajar hasta el tile (el destino de la actividad `viajar`), o nada: no lo recuerda, ya está ahí,
 * está en otro nivel, no es transitable o no conoce un camino.
 */
export function motivoParaIrA(actor: Entidad, destino: Tile): string | undefined {
	if (!actor.posicion) return SIN_CAMINO;
	if (!actor.visionComp?.memoria?.has(destino)) return NO_ESTUVO;
	if (destino.posicion.cz !== actor.posicion.cz) return OTRO_NIVEL;
	const desde = obtenerGlobal(actor.posicion);
	const hasta = obtenerGlobal(destino.posicion);
	if (desde.x === hasta.x && desde.y === hasta.y) return YA_ESTA;
	if (!puedePisar(actor, destino.terreno)) return SIN_LUGAR;
	return caminoDelViaje(actor, destino) ? undefined : SIN_CAMINO;
}

