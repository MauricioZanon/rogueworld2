import Mapa from '../../mapa/Mapa';
import { distanciaEntre } from '../../mapa/Posicion';
import type Tile from '../../mapa/Tile';
import { IdEntidad } from '../../types/types';
import { Eventos } from '../../utils/eventos/Eventos';
import { refrescarVisionDelJugador } from '../../utils/FOV/FOV';
import Definiciones from '../Definiciones';
import type Entidad from '../Entidad';
import { quitarDelInventario } from '../inventario';
import type Item from '../Item';

/** El terreno en que se siembra: lo que deja arar (AGR-1 de `specs/archivo/55-agricultura-y-conservacion.md`). */
export const TIERRA_LABRADA: IdEntidad = 'tilled_soil';

const SIN_TIERRA_LABRADA = 'There\'s no free tilled soil next to you.';

/** Las semillas que lleva el actor, una pila de cada una. */
export function semillasDe(actor: Entidad): Item[] {
	const semillas = (actor.inventarioComp?.items ?? []).filter(({ semillaComp }) => semillaComp);
	return semillas.filter((item, i) => semillas.findIndex(({ id }) => id === item.id) === i);
}

/**
 * Por qué el actor no puede sembrar la semilla en el tile (AGR-3), o `undefined` si puede: la tiene que llevar, y el tile (el suyo o uno de al
 * lado) tiene que ser tierra labrada sin nada encima.
 */
export function motivoParaNoSembrar(actor: Entidad, semilla: Item | undefined, tile: Tile): string | undefined {
	if (!semilla?.semillaComp) return 'You have no seeds.';
	if (!actor.inventarioComp?.items.includes(semilla)) return 'You aren\'t carrying it.';
	if (!actor.posicion || distanciaEntre(actor.posicion, tile.posicion) > 1) return 'It\'s too far away.';
	// El efectivo: bajo la nieve no se siembra.
	if (tile.terrenoEfectivo?.id !== TIERRA_LABRADA) return 'You can only sow on tilled soil.';
	if (tile.feature) return 'There\'s already something there.';
	if (tile.actor && tile.actor !== actor) return `The ${ tile.actor.nombreComp?.nombre ?? tile.actor.id } is in the way.`;
	return undefined;
}

/**
 * El tile donde el actor siembra sin elegirlo (desde el inventario): el primero libre de tierra labrada, entre los de al lado y el suyo, o por
 * qué no puede.
 */
export function dondeSembrar(actor: Entidad, semilla: Item): { tile?: Tile; motivo?: string } {
	if (!actor.posicion) return { motivo: SIN_TIERRA_LABRADA };
	const alcance = [...Mapa.obtenerTilesAdyacentes(actor.posicion), Mapa.obtenerTile(actor.posicion)];
	const tile = alcance.find((uno) => !motivoParaNoSembrar(actor, semilla, uno));
	return tile ? { tile } : { motivo: SIN_TIERRA_LABRADA };
}

/**
 * Siembra en el tile (AGR-3): gasta una semilla y pone el brote, que crece desde ahora (`Tile.cambioEn`, ver `mapa/rebrotes.ts`). Un turno; emite
 * `sembrar`. Devuelve `false` si no puede (`motivoParaNoSembrar`).
 */
export default (actor: Entidad, semilla: Item | undefined, tile: Tile): boolean => {
	if (motivoParaNoSembrar(actor, semilla, tile)) return false;
	const item = quitarDelInventario(actor, semilla, 1);
	tile.feature = Definiciones.obtener(semilla.semillaComp.cultivo);
	refrescarVisionDelJugador(tile, actor.flags.has('JUGADOR') ? actor : undefined);
	Eventos.emitir('sembrar', { actor, item, tile });
	return true;
};
