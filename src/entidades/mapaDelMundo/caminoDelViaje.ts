import { TAMAÑO_CHUNK } from '../../mapa/Chunk';
import Mapa from '../../mapa/Mapa';
import { PosicionGlobal, PosicionLocal, obtenerGlobal, obtenerLocal } from '../../mapa/Posicion';
import Tile from '../../mapa/Tile';
import { aStar } from '../../utils/path-finding/AStar';
import { Tiempo } from '../../utils/tiempo/Tiempo';
import { atravesarPara } from '../acciones/atravesar';
import type Entidad from '../Entidad';
import { motivoParaNoLlevar } from '../monturas';
import { dañaElTerreno, esPeligroso, puedePisar, terrenoDañino } from '../transitabilidad';
import { estaDescubierto } from './descubiertos';

/**
 * El camino de un viaje del mapa del mundo (spec `specs/archivo/33-mapa-del-mundo.md`, MAPV-2 a MAPV-4), el tile al que se
 * llega y por qué no se puede ir. Aparte de `viaje.ts` porque la actividad `viajar` lo usa y no puede importar las
 * locaciones (un ciclo con el `EventManager`).
 *
 * El camino pasa por lo que el actor recuerda y, en los chunks descubiertos de la superficie (`descubiertos.ts`), por
 * lo que no vio, que supone transitable: no revela el terreno que no vio, y la actividad lo vuelve a calcular cuando ve
 * que algo lo corta. Trabaja con posiciones: no genera chunks. Lo que recuerda de un chunk descargado lo mira por su terreno
 * (`Mapa.terrenoSinCargar`, PLD-4 de `specs/archivo/52-partidas-largas.md`): lo supone transitable si lo puede pisar sin dañarse.
 */

/** Hasta cuántos tiles revisa el camino de un viaje: los recordados alcanzan para varios chunks con rodeos. */
export const MAX_NODOS_DE_VIAJE = 40_000;

export const NO_ESTUVO = 'You haven\'t been there.';
export const YA_ESTA = 'You are already there.';
export const OTRO_NIVEL = 'That\'s on another level.';
export const SIN_LUGAR = 'You haven\'t seen anywhere to stand there.';
export const SIN_CAMINO = 'You don\'t know a way there.';

/** Si el actor recuerda la posición, esté o no cargado su chunk. */
export function recuerda(actor: Entidad, posicion: PosicionLocal): boolean {
	return !!actor.visionComp?.memoria?.has(posicion);
}

/** El tile de la posición, si el actor lo recuerda y su chunk está cargado (sin generarlo); si no, `null`. */
export function tileRecordado(actor: Entidad, posicion: PosicionLocal): Tile | null {
	if (!recuerda(actor, posicion) || !Mapa.existeChunk(posicion)) return null;
	return Mapa.obtenerTile(posicion);
}

/**
 * Si el actor puede viajar por la posición que recuerda: por su tile (`seViajaPor`) si el chunk está cargado y, si no, por
 * su terreno (PLD-4): lo pisa y no lo daña.
 */
export function seViajaPorLaPosicion(actor: Entidad, posicion: PosicionLocal): boolean {
	if (Mapa.existeChunk(posicion)) return seViajaPor(actor, Mapa.obtenerTile(posicion));
	const terreno = Mapa.terrenoEfectivoSinCargar(posicion);
	return puedePisar(actor, terreno) && !dañaElTerreno(actor, terreno);
}

/**
 * Si el actor puede viajar por el tile: lo pisa, su terreno no lo daña (AGU-5 de `specs/archivo/47-variantes-de-locaciones.md`: no cruza
 * un lago sin nadar) y puede llevar ahí su montura y su carro (MONM-5, CAR-3 de `specs/archivo/43-monturas-y-carros.md`).
 */
export function seViajaPor(actor: Entidad, tile: Tile): boolean {
	return puedePisar(actor, tile.terrenoEfectivo) && !terrenoDañino(actor, tile) && !motivoParaNoLlevar(actor, tile);
}

/**
 * Lo que el viaje supone transitable sin leer su tile: lo que el actor no recuerda en un chunk descubierto y lo que recuerda
 * en un chunk descargado, si se viaja por su terreno (PLD-4).
 */
function esSupuesta(actor: Entidad, posicion: PosicionLocal): boolean {
	if (!recuerda(actor, posicion)) return estaDescubierto(actor, posicion);
	return !Mapa.existeChunk(posicion) && seViajaPorLaPosicion(actor, posicion);
}

/**
 * La posición del chunk de `objetivo` más cercana a él (en línea recta) a la que el actor puede viajar: un tile que
 * recuerda y puede pisar sin dañarse o, en un chunk descubierto, uno que no vio. `null` si no hay. No genera el chunk.
 */
export function destinoCercaDe(actor: Entidad, objetivo: PosicionLocal): PosicionLocal | null {
	const centro = obtenerGlobal(objetivo);
	const { cx, cy, cz } = objetivo;
	const descubierto = estaDescubierto(actor, objetivo);
	let mejor: PosicionLocal | null = null;
	let distanciaMejor = Infinity;
	for (let tx = 0; tx < TAMAÑO_CHUNK; tx++) {
		for (let ty = 0; ty < TAMAÑO_CHUNK; ty++) {
			const posicion: PosicionLocal = { cx, cy, cz, tx, ty };
			if (recuerda(actor, posicion) ? !seViajaPorLaPosicion(actor, posicion) : !descubierto) continue;
			const { x, y } = obtenerGlobal(posicion);
			const distancia = ((x - centro.x) ** 2) + ((y - centro.y) ** 2);
			if (distancia < distanciaMejor) {
				mejor = posicion;
				distanciaMejor = distancia;
			}
		}
	}
	return mejor;
}

/**
 * El camino hasta la posición: por lo que el actor recuerda (como el del clic: abre puertas sin romperlas, rodea el fuego
 * que ve y el terreno que lo daña, salvo en el destino) y por lo supuesto, sin pisar los tiles que acepta `evitar` (salvo el destino). `null` si no
 * hay.
 */
function buscarCamino(actor: Entidad, destino: PosicionLocal, evitar?: (tile: Tile) => boolean): PosicionLocal[] | null {
	const memoria = actor.visionComp?.memoria;
	if (!memoria || !actor.posicion) return null;
	const visibles = actor.visionComp.tilesVisibles;
	const hasta = obtenerGlobal(destino);
	const esDestino = (tile: Tile): boolean => {
		const { x, y } = obtenerGlobal(tile.posicion);
		return x === hasta.x && y === hasta.y;
	};
	const camino = aStar(obtenerGlobal(actor.posicion), hasta, {
		puedePasar: (paso) => memoria.has(paso) && !motivoParaNoLlevar(actor, paso) && (
			esDestino(paso) || !((visibles?.has(paso) && esPeligroso(actor, paso)) || terrenoDañino(actor, paso) || evitar?.(paso))
		),
		supuesto: (posicion: PosicionGlobal) => esSupuesta(actor, obtenerLocal(posicion)),
		atravesar: atravesarPara(actor, { rompe: false }),
		actor,
		soloChunksGenerados: true,
		maxNodos: MAX_NODOS_DE_VIAJE,
	});
	return camino?.map(obtenerLocal) ?? null;
}

/** El último camino calculado por actor: el viaje lo pide al elegir el destino, al empezar y en el primer paso. */
const calculados = new WeakMap<Entidad, { clave: string, camino: PosicionLocal[] | null }>();

/**
 * El camino del viaje hasta la posición (sin incluir la del actor), o `null`. Sin `evitar`, recuerda el último por actor
 * mientras no cambien su posición, lo que recuerda, lo que descubrió ni el reloj. Devuelve una copia: quien la recibe la
 * puede consumir.
 */
export function caminoDelViaje(actor: Entidad, destino: PosicionLocal, evitar?: (tile: Tile) => boolean): PosicionLocal[] | null {
	if (evitar) return buscarCamino(actor, destino, evitar);
	const { x, y, z } = obtenerGlobal(actor.posicion);
	const destinoGlobal = obtenerGlobal(destino);
	const clave = [
		x, y, z, destinoGlobal.x, destinoGlobal.y, destinoGlobal.z,
		actor.visionComp?.memoria?.size, actor.chunksDescubiertos?.size, Tiempo.obtenerTranscurrido(),
	].join('|');
	let calculado = calculados.get(actor);
	if (calculado?.clave !== clave) {
		calculado = { clave, camino: buscarCamino(actor, destino) };
		calculados.set(actor, calculado);
	}
	return calculado.camino ? [...calculado.camino] : null;
}

/**
 * Por qué el actor no puede viajar hasta la posición (el destino de la actividad `viajar`), o nada: no la recuerda ni
 * está en un chunk descubierto, ya está ahí, está en otro nivel, recuerda que no se puede pisar o no conoce un camino.
 * No genera chunks.
 */
export function motivoParaIrA(actor: Entidad, destino: PosicionLocal): string | undefined {
	if (!actor.posicion) return SIN_CAMINO;
	const recordado = recuerda(actor, destino);
	if (!recordado && !estaDescubierto(actor, destino)) return NO_ESTUVO;
	if (destino.cz !== actor.posicion.cz) return OTRO_NIVEL;
	const desde = obtenerGlobal(actor.posicion);
	const hasta = obtenerGlobal(destino);
	if (desde.x === hasta.x && desde.y === hasta.y) return YA_ESTA;
	if (recordado && !seViajaPorLaPosicion(actor, destino)) return SIN_LUGAR;
	return caminoDelViaje(actor, destino) ? undefined : SIN_CAMINO;
}
