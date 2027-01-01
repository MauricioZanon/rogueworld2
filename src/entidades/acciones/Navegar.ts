import { TAMAÑO_CHUNK } from '../../mapa/Chunk';
import Mapa from '../../mapa/Mapa';
import type Tile from '../../mapa/Tile';
import { EventManager } from '../../utils/event-manager/eventManager';
import { Eventos } from '../../utils/eventos/Eventos';
import { actualizarVision } from '../../utils/FOV/FOV';
import { boteDe, lugarParaElPasajero, motivoParaNoDesembarcar, motivoParaNoEmbarcar, pasajeroPara } from '../botes';
import { cambiarCorrer } from '../correr';
import type Entidad from '../Entidad';
import { lugarLibreAlLado } from '../monturas';
import { cambiarSigilo } from '../sigilo';
import { cobrarYComer } from '../sustento';
import { pasarConLoDeEncima } from './Montar';

/**
 * Subir a un bote, bajar de él y moverlo (spec `specs/archivo/67-pesca-y-botes.md`, punto 4). Las consultas están en `botes.ts`. Subir y bajar son
 * un turno; si no se puede, devuelven `false` sin hacer nada.
 */

/** Sube al bote del tile (BOT-2), con el seguidor que tenga al lado (BOT-5), que sale del mapa y de la cola como una montura. */
export function embarcar(actor: Entidad, tile: Tile): boolean {
	if (motivoParaNoEmbarcar(actor, tile)) return false;
	const pasajero = pasajeroPara(actor, tile.feature);
	if (pasajero) {
		EventManager.quitar(pasajero);
		Mapa.obtenerTile(pasajero.posicion).actor = null;
		pasajero.posicion = undefined;
		actor.pasajero = pasajero;
	}
	// Si era lo que arrastraba, lo suelta.
	delete actor.arrastrando;
	mover(actor, tile);
	actor.navegando = { ...tile.posicion };
	cambiarSigilo(actor, false);
	cambiarCorrer(actor, false);
	actualizarVision(actor);
	Eventos.emitir('embarcar', { actor, tile, ...(pasajero ? { pasajero } : {}) });
	return true;
}

/** Baja en el tile de al lado (BOT-2): el bote queda donde está, y el pasajero baja en el primer tile libre. */
export function desembarcar(actor: Entidad, tile: Tile): boolean {
	if (motivoParaNoDesembarcar(actor, tile)) return false;
	const { pasajero } = actor;
	delete actor.navegando;
	mover(actor, tile);
	if (pasajero) bajarAlPasajero(actor, lugarParaElPasajero(actor, tile));
	actualizarVision(actor);
	Eventos.emitir('desembarcar', { actor, tile, ...(pasajero ? { pasajero } : {}) });
	return true;
}

function mover(actor: Entidad, tile: Tile): void {
	const origen = Mapa.obtenerTile(actor.posicion);
	if (origen === tile) return;
	if (origen.actor === actor) origen.actor = null;
	tile.actor = actor;
}

function bajarAlPasajero(actor: Entidad, lugar: Tile): void {
	const { pasajero } = actor;
	delete actor.pasajero;
	lugar.actor = pasajero;
	EventManager.agregar(pasajero);
	// Los días que pasaron a bordo (SEL-1 de `specs/archivo/66-seguidores.md`).
	cobrarYComer(pasajero);
}

/** Pasa el bote de `desde` a `hasta`, donde ya está el actor, con lo que lleva encima (BOT-3). Lo llama `Avanzar`. */
export function llevarElBote(actor: Entidad, desde: Tile, hasta: Tile): void {
	pasarConLoDeEncima(desde, hasta);
	actor.navegando = { ...hasta.posicion };
}

/** Si el actor ya no está en su bote (lo movió el debug, el bote desapareció), deja de navegar y el pasajero aparece cerca. */
export function revisarElBote(actor: Entidad): void {
	if (!actor.navegando || boteDe(actor)) return;
	delete actor.navegando;
	if (!actor.pasajero || !actor.posicion) return;
	const lugar = lugarLibreAlLado(actor, actor.pasajero) ?? Mapa.buscarTileLibreCercano(actor.posicion, TAMAÑO_CHUNK, () => true, actor.pasajero);
	if (lugar) bajarAlPasajero(actor, lugar);
}
