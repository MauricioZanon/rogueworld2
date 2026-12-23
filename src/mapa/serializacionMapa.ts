import Definiciones from '../entidades/Definiciones';
import Entidad from '../entidades/Entidad';
import { ItemSerializado, deserializarItem, serializarItem } from '../entidades/serializacion';
import { Tipo } from '../entidades/Tipos';
import { ItemNatural, contenidoNatural } from './builder/ChunkFactory';
import Chunk from './Chunk';
import { ChunksDescargados } from './chunksDescargados';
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
	/** Cuándo cambió a una feature que vuelve a crecer (RNR-2 de `specs/archivo/53-renovacion-del-mundo.md`): `Tile.cambioEn`. */
	cambioEn?: number,
};

/** Features que ya no existen: un guardado viejo que tiene una se carga sin ella. Las ramas caídas ahora son un item. */
const FEATURES_RETIRADAS: readonly string[] = ['fallen_branches'];

/** Un chunk guardado: su posición y sus tiles con diferencias. Los actores no van acá: se guardan aparte, con su posición. */
export type ChunkSerializado = ChunkPos & { tiles: TileSerializado[] };

/**
 * Las diferencias de los chunks modificados con lo que genera la semilla (EST-2, EST-3): las de los descargados
 * (`ChunksDescargados`, PLD-5 de `specs/archivo/52-partidas-largas.md`) y las de los cargados que se modificaron. Un chunk sin
 * diferencias (un cambio deshecho) no se guarda. Ordenados por nivel y posición: no dependen del orden en que se generaron
 * ni de cuáles están cargados.
 */
export function serializarChunks(): ChunkSerializado[] {
	const cargados = Mapa.obtenerChunksGenerados()
		.filter((chunk) => chunk.modificado)
		.map(serializarChunk);
	return [...ChunksDescargados.todos(), ...cargados]
		.filter((chunk) => chunk.tiles.length > 0)
		.sort((a, b) => (a.cz - b.cz) || (a.cx - b.cx) || (a.cy - b.cy));
}

/** Las diferencias del chunk con lo que genera la semilla (puede no tener ninguna). */
export function serializarChunk(chunk: Chunk): ChunkSerializado {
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
	if (tile.cambioEn !== undefined) {
		datos.cambioEn = tile.cambioEn;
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
 * Deja las diferencias guardadas en `ChunksDescargados` (EST-4, PLD-5): cada chunk se genera y se le aplican al pedirlo
 * (`Mapa.obtenerChunk`), así que cargar no genera los chunks lejanos. Antes revisa que todas sus definiciones existan y
 * sean del tipo que corresponde: si no, lanza un error que nombra el tile.
 */
export function restaurarChunks(chunks: ChunkSerializado[]): void {
	for (const datosChunk of chunks) {
		for (const datosTile of datosChunk.tiles) {
			validarTile(datosTile, `${ toString(datosChunk) } ${ datosTile.tx },${ datosTile.ty }`);
		}
	}
	for (const { cx, cy, cz, tiles } of chunks) {
		ChunksDescargados.guardar({ cx, cy, cz, tiles });
	}
}

/**
 * Aplica las diferencias guardadas al chunk recién generado: les cambia el terreno, la feature y los items a sus tiles. Los items, al
 * final: lo que se pudrieron desde que se guardaron depende de las features (el calor de una fogata de al lado).
 */
export function restaurarChunk(chunk: Chunk, datos: ChunkSerializado): void {
	const nombreDe = ({ tx, ty }: TileSerializado): string => `${ toString(datos) } ${ tx },${ ty }`;
	datos.tiles.forEach((datosTile) => restaurarTile(chunk.obtenerTile(datosTile), datosTile, nombreDe(datosTile)));
	datos.tiles.forEach((datosTile) => {
		const tile = chunk.obtenerTile(datosTile);
		if (datosTile.items) tile.quitarItemsNaturales();
		datosTile.items?.forEach((item) => tile.agregarItem(deserializarItem(item, `del tile ${ nombreDe(datosTile) }`)));
	});
}

/** La definición del terreno guardado en el tile, si difiere del que genera la semilla (sin crear el tile). */
export function terrenoGuardado(datos: TileSerializado | undefined): Entidad | undefined {
	return datos?.terreno === undefined ? undefined : definicionDeTipo(datos.terreno, Tipo.TERRENO);
}

function validarTile(datos: TileSerializado, nombre: string): void {
	try {
		if (datos.terreno !== undefined) definicionDeTipo(datos.terreno, Tipo.TERRENO);
		if (datos.feature != null && !FEATURES_RETIRADAS.includes(datos.feature)) definicionDeTipo(datos.feature, Tipo.FEATURE);
		datos.items?.forEach((item) => Definiciones.obtener(item.definicion));
	} catch (error) {
		throw new Error(`No se puede reconstruir el tile ${ nombre }: ${ (error as Error).message }`);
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
	// Después de la feature, que lo pone en la hora de ahora: la que tenía (RNR-2).
	if (datos.cambioEn !== undefined && tile.cambioEn !== undefined) {
		tile.cambioEn = datos.cambioEn;
	} else if (tile.feature?.rearma) {
		// Un lazo disparado del que el jugador ya se enteró (`avisarDeLosLazos`).
		tile.olvidarElCambio();
	}
}

function definicionDeTipo(id: string, tipo: Tipo): Entidad {
	const definicion = Definiciones.obtener(id);
	if (definicion.tipo !== tipo) {
		throw new Error(`${ id } no es un ${ tipo } (es ${ definicion.tipo })`);
	}
	return definicion;
}
