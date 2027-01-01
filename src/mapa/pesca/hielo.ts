import type Entidad from '../../entidades/Entidad';
import { EventManager } from '../../utils/event-manager/eventManager';
import { Eventos } from '../../utils/eventos/Eventos';
import { MS_POR_DIA_DE_JUEGO } from '../../utils/tiempo/calendario';
import { Tiempo } from '../../utils/tiempo/Tiempo';
import type Chunk from '../Chunk';
import { alCargarUnChunk } from '../chunksCargados';
import { claveDelInvierno, elAguaSeHielaEn } from '../invierno';
import Mapa from '../Mapa';
import { RegistroDeRebrotes } from '../registroDeRebrotes';
import type Tile from '../Tile';

/**
 * El hielo de los lagos (spec `specs/archivo/67-pesca-y-botes.md`, HIE-3 y HIE-6): los hoyos se cierran, y los peces que se ven se van
 * cuando se hiela el agua. Por fecha, al cargar el chunk y, en los cargados, cada hora de juego.
 */

/** Cuántos días dura un hoyo en el hielo. */
export const DIAS_DEL_HOYO = 1;

/** Cierra el hoyo del tile si pasó `DIAS_DEL_HOYO` o si se derritió el hielo (HIE-3). Avisa si se cerró por el frío y el jugador lo ve. */
export function revisarHoyo(tile: Tile, ahora = Tiempo.obtenerTranscurrido()): boolean {
	if (!tile.feature?.hoyo) return false;
	const enElHielo = elAguaSeHielaEn(tile.posicion, ahora);
	if (enElHielo && tile.cambioEn !== undefined && ahora < tile.cambioEn + (DIAS_DEL_HOYO * MS_POR_DIA_DE_JUEGO)) return false;
	tile.feature = null;
	if (enElHielo && EventManager.obtenerJugador()?.visionComp?.tilesVisibles?.has(tile)) Eventos.emitir('hoyoCerrado', { tile });
	return true;
}

/** Si el actor vive solo en el agua (`soloPor`): un pez. */
export function viveEnElAgua({ movimientoComp }: Entidad): boolean {
	return !!movimientoComp?.soloPor?.includes('AGUA');
}

/** Saca del mapa al pez del tile si el agua se heló (HIE-6): se va a lo hondo, no muere. */
function irseAlFondo({ actor, terrenoEfectivo }: Tile): void {
	if (!actor || !viveEnElAgua(actor) || !terrenoEfectivo.flags.has('HIELO')) return;
	Mapa.sacarSinCargar(actor);
	actor.aiComp.estaActivo = false;
	EventManager.quitar(actor);
}

let ultimaClave: string | null = null;

/** Los hoyos de los chunks cargados y, si cambió el día, los peces: lo llama el `EventManager` cada hora de juego. */
export function revisarElHielo(ahora = Tiempo.obtenerTranscurrido()): void {
	RegistroDeRebrotes.todos().forEach((tile) => revisarHoyo(tile, ahora));
	const clave = claveDelInvierno(ahora);
	if (clave === ultimaClave) return;
	ultimaClave = clave;
	Mapa.obtenerChunksGenerados().forEach((chunk) => chunk.obtenerTiles().forEach(irseAlFondo));
}

alCargarUnChunk((chunk: Chunk) => chunk.obtenerTiles().forEach((tile) => {
	revisarHoyo(tile);
	irseAlFondo(tile);
}));
