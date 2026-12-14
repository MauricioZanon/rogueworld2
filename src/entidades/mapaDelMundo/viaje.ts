import { TAMAÑO_CHUNK } from '../../mapa/Chunk';
import { Locacion, locacionDeLaRegion } from '../../mapa/locaciones/locaciones';
import { regionDe } from '../../mapa/locaciones/regiones';
import Mapa from '../../mapa/Mapa';
import { ChunkPos, obtenerGlobal, PosicionGlobal } from '../../mapa/Posicion';
import Tile from '../../mapa/Tile';
import { Actividades } from '../actividades/Actividades';
import type Entidad from '../Entidad';
import { puedePisar } from '../transitabilidad';
import { NO_ESTUVO, OTRO_NIVEL, SIN_LUGAR, YA_ESTA, caminoDelViaje, motivoParaIrA } from './caminoDelViaje';
import { conoceLaLocacion, estaExplorado } from './conocimiento';

export { MAX_NODOS_DE_VIAJE } from './caminoDelViaje';

/**
 * Viajar con el mapa del mundo (spec `specs/archivo/mapa-del-mundo.md`, punto 4): a qué tile del chunk elegido, por qué no se puede y el camino, que
 * es el del clic (solo por lo que el actor recuerda) con muchos más nodos. La actividad que lo sigue es `viajar`.
 */

/** La locación conocida por el actor cuyo centro está en la columna de ese chunk (en cualquier nivel), o `null`. */
export function locacionDelChunk(actor: Entidad, chunk: ChunkPos): Locacion | null {
	const locacion = locacionDeLaRegion(regionDe(chunk));
	if (!locacion || locacion.centro.cx !== chunk.cx || locacion.centro.cy !== chunk.cy) return null;
	return conoceLaLocacion(actor, locacion) ? locacion : null;
}

/** El punto del chunk al que se viaja: el centro de su locación conocida o, si no tiene, el del chunk. */
function objetivoDelChunk(actor: Entidad, chunk: ChunkPos): PosicionGlobal {
	const locacion = locacionDelChunk(actor, chunk);
	if (locacion) return { ...obtenerGlobal(locacion.centro), z: chunk.cz };
	const mitad = Math.floor(TAMAÑO_CHUNK / 2);
	return obtenerGlobal({ ...chunk, tx: mitad, ty: mitad });
}

/**
 * El tile del chunk al que se viaja (MAPV-1): el que el actor recuerda, transitable y más cercano (en línea recta) al centro
 * de la locación conocida del chunk o, si no tiene, al centro del chunk. `null` si no recuerda ninguno. No genera el chunk.
 */
export function destinoEnElChunk(actor: Entidad, chunk: ChunkPos): Tile | null {
	const memoria = actor.visionComp?.memoria;
	if (!memoria?.size || !Mapa.existeChunk(chunk)) return null;
	const objetivo = objetivoDelChunk(actor, chunk);
	let mejor: Tile | null = null;
	let distanciaMejor = Infinity;
	for (const tile of Mapa.obtenerChunk(chunk).obtenerTiles()) {
		if (!memoria.has(tile) || !puedePisar(actor, tile.terreno)) continue;
		const { x, y } = obtenerGlobal(tile.posicion);
		const distancia = ((x - objetivo.x) ** 2) + ((y - objetivo.y) ** 2);
		if (distancia < distanciaMejor) {
			mejor = tile;
			distanciaMejor = distancia;
		}
	}
	return mejor;
}

/**
 * Por qué el actor no puede viajar a ese chunk (MAPV-3), o nada: no lo exploró, es en el que está, está en otro nivel, no
 * recuerda dónde pararse o no conoce un camino. No mira los enemigos a la vista: eso lo dice la actividad al empezar.
 */
export function motivoParaViajar(actor: Entidad, chunk: ChunkPos): string | undefined {
	if (!estaExplorado(actor, chunk)) return NO_ESTUVO;
	const { cx, cy, cz } = actor.posicion;
	if (chunk.cz !== cz) return OTRO_NIVEL;
	if (chunk.cx === cx && chunk.cy === cy) return YA_ESTA;
	const destino = destinoEnElChunk(actor, chunk);
	if (!destino) return SIN_LUGAR;
	return motivoParaIrA(actor, destino);
}

/**
 * Empieza a viajar al chunk (MAPV-3): la actividad `viajar` con el destino (`origen`), la locación conocida del chunk
 * (`recurso`), el camino y su largo (`total`). Devuelve si la empezó.
 */
export function viajarA(actor: Entidad, chunk: ChunkPos): boolean {
	if (motivoParaViajar(actor, chunk)) return false;
	const destino = destinoEnElChunk(actor, chunk);
	const locacion = locacionDelChunk(actor, chunk);
	const opciones = { origen: destino.posicion, ...(locacion ? { recurso: locacion.tipo.id } : {}) };
	if (!Actividades.empezar(actor, 'viajar', opciones)) return false;
	const camino = caminoDelViaje(actor, destino);
	actor.actividad.camino = camino;
	actor.actividad.total = camino.length;
	return true;
}
