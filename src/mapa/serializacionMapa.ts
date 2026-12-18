import Definiciones from '../entidades/Definiciones';
import Entidad from '../entidades/Entidad';
import { ItemSerializado, deserializarItem, serializarItem } from '../entidades/serializacion';
import { Tipo } from '../entidades/Tipos';
import { ItemNatural, contenidoNatural } from './builder/ChunkFactory';
import Chunk from './Chunk';
import Mapa from './Mapa';
import { ChunkPos, toString } from './Posicion';
import Tile from './Tile';

/**
 * Un tile guardado: su posición en el chunk y solo lo que difiere de lo que genera la semilla (EST-2 de
 * `specs/archivo/08-guardar-y-cargar.md`). `feature: null` es una feature generada que se quitó.
 */
export type TileSerializado = {
	tx: number,
	ty: number,
	terreno?: string,
	feature?: string | null,
	/** De abajo hacia arriba, como en el tile. Reemplazan a los que genera la semilla: `[]` es que se los llevaron. */
	items?: ItemSerializado[],
};

/** Features que ya no existen: un guardado viejo que tiene una se carga sin ella. Las ramas caídas ahora son un item. */
const FEATURES_RETIRADAS: readonly string[] = ['fallen_branches'];

/** Un chunk guardado: su posición y sus tiles con diferencias. Los actores no van acá: se guardan aparte, con su posición. */
export type ChunkSerializado = ChunkPos & { tiles: TileSerializado[] };

/**
 * Las diferencias de los chunks modificados con lo que genera la semilla (EST-2, EST-3). Un chunk sin diferencias (un
 * cambio deshecho) no se guarda. Ordenados por nivel y posición: no dependen del orden en que se generaron.
 */
export function serializarChunks(): ChunkSerializado[] {
	return Mapa.obtenerChunksGenerados()
		.filter((chunk) => chunk.modificado)
		.map(serializarChunk)
		.filter((chunk) => chunk.tiles.length > 0)
		.sort((a, b) => (a.cz - b.cz) || (a.cx - b.cx) || (a.cy - b.cy));
}

function serializarChunk(chunk: Chunk): ChunkSerializado {
	const { cx, cy, cz } = chunk.posicion;
	const tiles = chunk.obtenerTiles().map(serializarTile).filter((tile): tile is TileSerializado => tile !== null);
	return { cx, cy, cz, tiles };
}

/** Lo que difiere del tile generado, o `null` si no difiere en nada. Compara ids: un tile guarda la definición que tenía. */
function serializarTile(tile: Tile): TileSerializado | null {
	const natural = contenidoNatural(tile.posicion);
	const { tx, ty } = tile.posicion;
	const datos: TileSerializado = { tx, ty };
	let difiere = false;
	if (tile.terreno?.id !== natural.terreno.id) {
		datos.terreno = tile.terreno.id;
		difiere = true;
	}
	if ((tile.feature?.id ?? null) !== (natural.feature?.id ?? null)) {
		datos.feature = tile.feature?.id ?? null;
		difiere = true;
	}
	if (!tieneLosItemsNaturales(tile, natural.item)) {
		datos.items = tile.items.map(serializarItem);
		difiere = true;
	}
	return difiere ? datos : null;
}

function tieneLosItemsNaturales(tile: Tile, natural: ItemNatural | null): boolean {
	if (!natural) return tile.items.length === 0;
	const [item] = tile.items;
	return tile.items.length === 1 && item.idInstancia === natural.idInstancia && item.cantidad === natural.cantidad;
}

/**
 * Aplica las diferencias guardadas sobre los chunks que genera la semilla (EST-4): genera cada chunk y les cambia el
 * terreno, la feature y los items a sus tiles. Lanza un error que nombra el tile si una definición ya no existe o no es
 * del tipo que corresponde.
 */
export function restaurarChunks(chunks: ChunkSerializado[]): void {
	for (const datosChunk of chunks) {
		const chunk = Mapa.obtenerChunk(datosChunk);
		for (const datosTile of datosChunk.tiles) {
			restaurarTile(chunk.obtenerTile(datosTile), datosTile, `${ toString(datosChunk) } ${ datosTile.tx },${ datosTile.ty }`);
		}
	}
}

function restaurarTile(tile: Tile, datos: TileSerializado, nombre: string): void {
	try {
		if (datos.terreno !== undefined) {
			tile.terreno = definicionDeTipo(datos.terreno, Tipo.TERRENO);
		}
		if (datos.feature !== undefined) {
			tile.feature = datos.feature === null || FEATURES_RETIRADAS.includes(datos.feature) ? null : definicionDeTipo(datos.feature, Tipo.FEATURE);
		}
	} catch (error) {
		throw new Error(`No se puede reconstruir el tile ${ nombre }: ${ (error as Error).message }`);
	}
	if (datos.items) tile.quitarItemsNaturales();
	datos.items?.forEach((item) => tile.agregarItem(deserializarItem(item, `del tile ${ nombre }`)));
}

function definicionDeTipo(id: string, tipo: Tipo): Entidad {
	const definicion = Definiciones.obtener(id);
	if (definicion.tipo !== tipo) {
		throw new Error(`${ id } no es un ${ tipo } (es ${ definicion.tipo })`);
	}
	return definicion;
}
