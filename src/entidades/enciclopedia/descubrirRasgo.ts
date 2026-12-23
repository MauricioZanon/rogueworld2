import Mapa from '../../mapa/Mapa';
import type Tile from '../../mapa/Tile';
import { EventManager } from '../../utils/event-manager/eventManager';
import type Entidad from '../Entidad';
import { anotarRasgo, RasgoDescubierto } from './conocimiento';

/**
 * El jugador descubre un rasgo de la criatura (CRU-1 de `specs/archivo/61-criaturas.md`), si ve el tile donde está (o donde estaba, `tile`): queda
 * anotado para la enciclopedia. Aparte de `conocimiento.ts`, que no importa nada.
 */
export function descubrirRasgo(criatura: Entidad, rasgo: RasgoDescubierto, tile: Tile = Mapa.obtenerTile(criatura.posicion)): void {
	const jugador = EventManager.obtenerJugador();
	if (jugador && jugador !== criatura && jugador.visionComp?.tilesVisibles?.has(tile)) anotarRasgo(jugador, criatura.id, rasgo);
}
