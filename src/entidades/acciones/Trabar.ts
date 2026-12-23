import type { LadoDeTranca } from '../../datos/esquemas/componentes';
import { aplicarDireccion, distanciaEntre } from '../../mapa/Posicion';
import Mapa from '../../mapa/Mapa';
import Tile from '../../mapa/Tile';
import { Eventos } from '../../utils/eventos/Eventos';
import { refrescarVisionDelJugador } from '../../utils/FOV/FOV';
import Definiciones from '../Definiciones';
import type Entidad from '../Entidad';
import { quitarDelInventario } from '../inventario';
import type Item from '../Item';
import { direccionDelLado, ladosDe } from './puertas';

/**
 * Trabar una puerta cerrada desde adentro (spec `specs/archivo/56-refugio-y-base.md`, punto 3): gasta la tranca que lleva el actor y la puerta pasa a
 * ser la trabada de su lado. Destrabarla (`Destrabar.ts`) la devuelve.
 */

/** La puerta trabada de ese lado que, al destrabarla, vuelve a ser esta: sale de los datos (`tranca.queda`). */
function trabadaDe(puerta: Entidad | null | undefined, lado?: LadoDeTranca): Entidad | undefined {
	if (!puerta?.abrir) return undefined;
	return Definiciones.todas().find(({ tranca }) => tranca?.queda === puerta.id && !!tranca.devuelve && (!lado || tranca.lado === lado));
}

/** Si el terreno del tile es una puerta cerrada que se puede trabar. */
export function esTrabable(tile: Tile): boolean {
	return !!trabadaDe(tile.terreno);
}

/** La tranca que lleva el actor para esa puerta, o `undefined`. */
function trancaDe(actor: Entidad, tile: Tile): Item | undefined {
	const devuelve = trabadaDe(tile.terreno)?.tranca.devuelve;
	return actor.inventarioComp?.items.find(({ id }) => id === devuelve);
}

/**
 * De qué lado de la puerta está el actor (TRB-2). En diagonal está de dos lados: el que da a donde se puede estar (el otro es la pared en que está la
 * puerta) y, si los dos, el del norte o el sur.
 */
function ladoDelActor(actor: Entidad, tile: Tile): LadoDeTranca {
	const lados = ladosDe(actor.posicion, tile);
	return lados.find((lado) => !Mapa.obtenerTile(aplicarDireccion(tile.posicion, direccionDelLado(lado))).terreno?.flags.has('INTRANSITABLE')) ?? lados[0];
}

/**
 * Por qué el actor no puede trabar la puerta del tile (TRB-2), o `undefined`: tiene que ser una puerta cerrada común (sin llave), estar al lado, y
 * el actor, abrir puertas y llevar una tranca.
 */
export function motivoParaTrabar(actor: Entidad, tile: Tile): string | undefined {
	if (!esTrabable(tile)) return 'You can only bar a closed door.';
	if (!actor.posicion || distanciaEntre(actor.posicion, tile.posicion) !== 1) return 'It\'s too far away.';
	if (!actor.flags.has('ABRE_PUERTAS')) return 'You can\'t open doors.';
	return trancaDe(actor, tile) ? undefined : 'You need a door bar.';
}

/** Traba la puerta (TRB-2): un turno. Emite `trabar`. Devuelve `false` (no lo consume) si no puede. */
export default (actor: Entidad, tile: Tile): boolean => {
	if (motivoParaTrabar(actor, tile)) return false;
	const trabada = trabadaDe(tile.terreno, ladoDelActor(actor, tile));
	if (!trabada) return false;
	quitarDelInventario(actor, trancaDe(actor, tile), 1);
	tile.terreno = trabada;
	refrescarVisionDelJugador(tile, actor.flags.has('JUGADOR') ? actor : undefined);
	Eventos.emitir('trabar', { actor, tile });
	return true;
};
