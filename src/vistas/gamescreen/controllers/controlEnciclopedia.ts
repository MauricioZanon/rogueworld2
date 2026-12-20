import { PestañaDeLaEnciclopedia, anotar, esCategoriaQueSeAnota } from '../../../entidades/enciclopedia/conocimiento';
import { entradasDeLocaciones, LocacionesDeLaEntrada } from '../../../entidades/mapaDelMundo/conocimiento';
import type Entidad from '../../../entidades/Entidad';
import Mapa from '../../../mapa/Mapa';
import { PosicionLocal } from '../../../mapa/Posicion';
import Tile from '../../../mapa/Tile';
import { useStore } from '../../../store/store';
import { normalizar } from '../../componentes/ListaFiltrable';
import { nombreDeLaEntrada } from '../utils/entradaDeLaEnciclopedia';
import { avisar } from './accionesDelJugador';

/**
 * La enciclopedia (spec `specs/archivo/25-ayuda-en-el-juego.md`, sección 3): lo que el personaje conoce, por categoría, y los accesos
 * a una entrada desde el modo mirar, el menú contextual, el inventario y el sidebar. Abrirla no consume el turno: es una
 * ventana, y con ella abierta el juego está en pausa. También con la partida terminada (solo muestra).
 */

/** Una entrada de la enciclopedia. */
export type ObjetivoDeLaEnciclopedia = { categoria: PestañaDeLaEnciclopedia, id: string };

export const NO_SE_VE = 'You can\'t see it from here.';

/** Los nombres de las pestañas (`Creatures (4)`, con cuántas conoce). */
export const NOMBRES_DE_LAS_CATEGORIAS: Record<PestañaDeLaEnciclopedia, string> = {
	criaturas: 'Creatures',
	items: 'Items',
	efectos: 'Effects',
	terrenos: 'Terrain',
	locaciones: 'Places',
};

/**
 * Abre la enciclopedia; con un `objetivo`, en su pestaña y con su entrada resaltada. Lo que se examina se está viendo: si
 * el personaje todavía no lo conoce, lo anota antes de abrirla (ENCV-6), así que nunca se abre una entrada vacía. Las
 * locaciones no se anotan: salen de lo que sabe del mapa del mundo.
 */
export function abrirEnciclopedia(objetivo?: ObjetivoDeLaEnciclopedia): void {
	const { player, setVentana } = useStore.getState();
	if (objetivo && player && esCategoriaQueSeAnota(objetivo.categoria)) anotar(player, objetivo.categoria, objetivo.id);
	setVentana({ tipo: 'enciclopedia', ...(objetivo ? { objetivo: { ...objetivo } } : {}) });
}

/**
 * Los ids que conoce de la pestaña, ordenados por nombre (sin mayúsculas ni tildes). Los de las locaciones salen de
 * `locaciones` (`entradasDeLocaciones`, para calcularlo una sola vez) o, sin él, se calculan.
 */
export function entradasConocidas(
	jugador: Entidad | null,
	categoria: PestañaDeLaEnciclopedia,
	locaciones?: ReadonlyMap<string, LocacionesDeLaEntrada>
): string[] {
	const ids = esCategoriaQueSeAnota(categoria)
		? [...(jugador?.enciclopedia?.[categoria] ?? [])]
		: [...(locaciones ?? entradasDeLocaciones(jugador)).keys()];
	const nombres = new Map(ids.map((id) => [id, normalizar(nombreDeLaEntrada(categoria, id))]));
	return ids.sort((a, b) => nombres.get(a).localeCompare(nombres.get(b)) || a.localeCompare(b));
}

/** La pestaña siguiente (Tab), y de la última a la primera. */
export function categoriaSiguiente(categoria: PestañaDeLaEnciclopedia, categorias: readonly PestañaDeLaEnciclopedia[]): PestañaDeLaEnciclopedia {
	return categorias[(categorias.indexOf(categoria) + 1) % categorias.length];
}

/** Una cosa del tile que se puede buscar en la enciclopedia, con cómo se nombra en el menú (`the goblin`, `grass`). */
export type CosaDelTile = ObjetivoDeLaEnciclopedia & { nombre: string };

/**
 * Lo que hay en el tile, de arriba hacia abajo: el actor (salvo el jugador), los items visibles (uno por definición), la
 * feature y el terreno. El actor, los items y la feature van con artículo; el terreno, sin él (`grass`).
 */
export function cosasDelTile(tile: Tile, jugador: Entidad | null): CosaDelTile[] {
	const cosas: CosaDelTile[] = [];
	if (tile.actorVisible && tile.actorVisible !== jugador) {
		cosas.push({ categoria: 'criaturas', id: tile.actorVisible.id, nombre: `the ${ tile.actorVisible.nombreComp.nombre }` });
	}
	const items = new Set<string>();
	[...tile.itemsVisibles].reverse().forEach((item) => {
		if (items.has(item.id)) return;
		items.add(item.id);
		cosas.push({ categoria: 'items', id: item.id, nombre: `the ${ item.nombreComp.nombre }` });
	});
	if (tile.feature) cosas.push({ categoria: 'terrenos', id: tile.feature.id, nombre: `the ${ tile.feature.nombreComp.nombre }` });
	if (tile.terreno) cosas.push({ categoria: 'terrenos', id: tile.terreno.id, nombre: tile.terreno.nombreComp.nombre });
	return cosas;
}

/** Si el jugador ve el tile ahora. */
function veElTile(jugador: Entidad | null, tile: Tile): boolean {
	return !!jugador?.visionComp?.tilesVisibles?.has(tile);
}

/**
 * Examinar (ENCV-4): abre la entrada de lo que está en esa posición (el actor; si no hay, el item de arriba; si no, la
 * feature; si no, el terreno). En un tile que no ve, la consola dice que no se ve desde ahí.
 */
export function examinar(posicion: PosicionLocal): void {
	const { player } = useStore.getState();
	const tile = Mapa.obtenerTile(posicion);
	const cosa = veElTile(player, tile) ? cosasDelTile(tile, player)[0] : undefined;
	if (!cosa) {
		avisar(NO_SE_VE);
		return;
	}
	abrirEnciclopedia({ categoria: cosa.categoria, id: cosa.id });
}

/** El prefijo del id de las opciones `Look up …` del menú contextual: `buscar:criaturas:goblin`. */
const PREFIJO_BUSCAR = 'buscar:';

export type IdBuscar = `buscar:${ string }`;

/** Las opciones `Look up …` del menú contextual de un tile visible (ENCV-5): una por cosa, sin tecla propia. */
export function opcionesParaBuscar(tile: Tile): { id: IdBuscar, texto: string }[] {
	const { player } = useStore.getState();
	if (!veElTile(player, tile)) return [];
	return cosasDelTile(tile, player).map(({ categoria, id, nombre }) => ({
		id: `${ PREFIJO_BUSCAR }${ categoria }:${ id }` as IdBuscar,
		texto: `Look up ${ nombre }`,
	}));
}

/** Si el id es de una opción `Look up …`. */
export function esOpcionParaBuscar(id: string): id is IdBuscar {
	return id.startsWith(PREFIJO_BUSCAR);
}

/** La entrada de una opción `Look up …`. */
export function objetivoDeLaOpcion(id: IdBuscar): ObjetivoDeLaEnciclopedia {
	const [categoria, ...resto] = id.slice(PREFIJO_BUSCAR.length).split(':');
	return { categoria: categoria as PestañaDeLaEnciclopedia, id: resto.join(':') };
}
