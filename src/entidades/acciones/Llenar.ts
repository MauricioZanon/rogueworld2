import Mapa from '../../mapa/Mapa';
import { distanciaEntre } from '../../mapa/Posicion';
import type Tile from '../../mapa/Tile';
import { IdEntidad } from '../../types/types';
import { Eventos } from '../../utils/eventos/Eventos';
import { aguaDe, motivoPorElAgua } from '../agua';
import type Entidad from '../Entidad';
import EntidadFactory from '../EntidadFactory';
import { quitarDelInventario } from '../inventario';
import type Item from '../Item';
import { entregar } from '../recoleccion';

/** El frasco vacío: lo que deja beber uno de agua, y el único que se llena. */
export const FRASCO_VACIO: IdEntidad = 'empty_flask';
const DE_AGUA_LIMPIA: IdEntidad = 'flask_of_water';
const DE_AGUA_SUCIA: IdEntidad = 'flask_of_unboiled_water';

/** El frasco vacío que lleva el actor, o `undefined`. */
export function frascoVacioDe(actor: Entidad): Item | undefined {
	return actor.inventarioComp?.items.find(({ id }) => id === FRASCO_VACIO);
}

/**
 * Por qué el actor no puede llenar el frasco en ese tile (HRV-3 de `specs/archivo/55-agricultura-y-conservacion.md`), o `undefined` si puede:
 * tiene que llevar un frasco vacío y estar en el agua o al lado, y el agua no puede ser barro, ni salada, ni estar helada.
 */
export function motivoParaNoLlenar(actor: Entidad, frasco: Item | undefined, tile: Tile): string | undefined {
	if (frasco?.id !== FRASCO_VACIO || !actor.inventarioComp?.items.includes(frasco)) return 'You have no empty flask.';
	if (!actor.posicion || distanciaEntre(actor.posicion, tile.posicion) > 1) return 'It\'s too far away.';
	const agua = aguaDe(tile);
	if (!agua) return 'There\'s no water there.';
	return motivoPorElAgua(agua) ?? (agua.llenaFrascos ? undefined : 'It\'s too thick to fill a flask.');
}

/**
 * El tile donde el actor llena un frasco sin elegirlo (desde el inventario): el del agua más limpia entre el suyo y los de al lado, o por qué no
 * puede.
 */
export function dondeLlenar(actor: Entidad, frasco: Item | undefined): { tile?: Tile; motivo?: string } {
	const conAgua = tilesAlAlcance(actor).filter((tile) => aguaDe(tile));
	const [mejor] = conAgua.filter((tile) => !motivoParaNoLlenar(actor, frasco, tile)).sort((a, b) => aguaDe(a).suciedad - aguaDe(b).suciedad);
	if (mejor) return { tile: mejor };
	return { motivo: conAgua.length ? motivoParaNoLlenar(actor, frasco, conAgua[0]) : 'There\'s no water nearby.' };
}

/**
 * Llena un frasco vacío (uno de la pila) en el agua del tile (HRV-3): queda uno de agua sin hervir o, en el pozo, uno de agua. Un turno; emite
 * `llenar`. Devuelve `false` si no puede (`motivoParaNoLlenar`).
 */
export default (actor: Entidad, frasco: Item | undefined, tile: Tile): boolean => {
	if (motivoParaNoLlenar(actor, frasco, tile)) return false;
	quitarDelInventario(actor, frasco, 1);
	const item = EntidadFactory.crearItem(aguaDe(tile).suciedad > 0 ? DE_AGUA_SUCIA : DE_AGUA_LIMPIA);
	const { enElSuelo } = entregar(actor, [item]);
	Eventos.emitir('llenar', { actor, id: item.id, tile, enElSuelo: enElSuelo.length > 0 });
	return true;
};

/** El tile del actor y los de al lado. */
function tilesAlAlcance({ posicion }: Entidad): Tile[] {
	return posicion ? [Mapa.obtenerTile(posicion), ...Mapa.obtenerTilesAdyacentes(posicion)] : [];
}
