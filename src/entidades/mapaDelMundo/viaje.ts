import { TAMAÑO_CHUNK } from '../../mapa/Chunk';
import { Locacion, locacionDeLaRegion, locacionDelSubsuelo } from '../../mapa/locaciones/locaciones';
import { regionDe } from '../../mapa/locaciones/regiones';
import { ChunkPos, obtenerGlobal, obtenerLocal, PosicionLocal } from '../../mapa/Posicion';
import { Actividades } from '../actividades/Actividades';
import type Entidad from '../Entidad';
import { NO_ESTUVO, OTRO_NIVEL, SIN_LUGAR, YA_ESTA, caminoDelViaje, destinoCercaDe, motivoParaIrA } from './caminoDelViaje';
import { conoceLaLocacion, estaExplorado } from './conocimiento';
import { estaDescubierto } from './descubiertos';
import { presentacionDe } from './variantes';

export { MAX_NODOS_DE_VIAJE } from './caminoDelViaje';

/**
 * Viajar con el mapa del mundo (spec `specs/archivo/33-mapa-del-mundo.md`, punto 4): a qué lugar del chunk elegido, por qué
 * no se puede y el camino (ver `caminoDelViaje.ts`). Se puede viajar a todo chunk que el mapa muestra: los explorados y
 * los descubiertos. La actividad que lo sigue es `viajar`.
 */

/** La locación conocida por el actor cuyo centro está en la columna de ese chunk, o `null`: en el subsuelo profundo, las de ese nivel. */
export function locacionDelChunk(actor: Entidad, chunk: ChunkPos): Locacion | null {
	const locacion = chunk.cz > 1 ? locacionDelSubsuelo(chunk) : locacionDeLaRegion(regionDe(chunk));
	if (!locacion || locacion.centro.cx !== chunk.cx || locacion.centro.cy !== chunk.cy) return null;
	return conoceLaLocacion(actor, locacion) ? locacion : null;
}

/** El punto del chunk al que se viaja: el centro de su locación conocida o, si no tiene, el del chunk. */
function objetivoDelChunk(actor: Entidad, chunk: ChunkPos): PosicionLocal {
	const locacion = locacionDelChunk(actor, chunk);
	if (locacion) return obtenerLocal({ ...obtenerGlobal(locacion.centro), z: chunk.cz });
	const mitad = Math.floor(TAMAÑO_CHUNK / 2);
	return { ...chunk, tx: mitad, ty: mitad };
}

/**
 * El lugar del chunk al que se viaja (MAPV-1): el más cercano (en línea recta) al centro de la locación conocida del chunk
 * o, si no tiene, al centro del chunk, entre los tiles que el actor recuerda y puede pisar y, si el chunk está
 * descubierto, los que no vio. `null` si no hay. No genera el chunk.
 */
export function destinoEnElChunk(actor: Entidad, chunk: ChunkPos): PosicionLocal | null {
	return destinoCercaDe(actor, objetivoDelChunk(actor, chunk));
}

/**
 * Por qué el actor no puede viajar a ese chunk (MAPV-3), o nada: no lo exploró ni lo descubrió, es en el que está, está
 * en otro nivel, no hay dónde pararse o no conoce un camino. No mira los enemigos a la vista: eso lo dice la actividad al
 * empezar.
 */
export function motivoParaViajar(actor: Entidad, chunk: ChunkPos): string | undefined {
	if (!estaExplorado(actor, chunk) && !estaDescubierto(actor, chunk)) return NO_ESTUVO;
	const { cx, cy, cz } = actor.posicion;
	if (chunk.cz !== cz) return OTRO_NIVEL;
	if (chunk.cx === cx && chunk.cy === cy) return YA_ESTA;
	const destino = destinoEnElChunk(actor, chunk);
	if (!destino) return SIN_LUGAR;
	return motivoParaIrA(actor, destino);
}

/**
 * Empieza a viajar al chunk (MAPV-3): la actividad `viajar` con el destino (`origen`), la locación conocida del chunk
 * (`recurso`: el id de su variante, si la conoce, o el de su tipo), el camino y su largo (`total`). Devuelve si la empezó.
 */
export function viajarA(actor: Entidad, chunk: ChunkPos): boolean {
	if (motivoParaViajar(actor, chunk)) return false;
	const destino = destinoEnElChunk(actor, chunk);
	const locacion = locacionDelChunk(actor, chunk);
	const opciones = { origen: destino, ...(locacion ? { recurso: presentacionDe(locacion, actor).id } : {}) };
	if (!Actividades.empezar(actor, 'viajar', opciones)) return false;
	const camino = caminoDelViaje(actor, destino);
	actor.actividad.camino = camino;
	actor.actividad.total = camino.length;
	return true;
}
