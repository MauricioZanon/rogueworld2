import Entidad from '../../entidades/Entidad';
import EntidadFactory from '../../entidades/EntidadFactory';
import Item from '../../entidades/Item';
import { IdEntidad } from '../../types/types';
import RNG from '../../utils/RNG/RNG';
import Chunk, { TAMAÑO_CHUNK } from '../Chunk';
import { ChunkPos, PosicionLocal, obtenerGlobal } from '../Posicion';
import { escaleraNaturalEn } from '../subsuelo/descensos';
import Tile from '../Tile';
import { biomaDelTerreno, CANAL_DE_RECURSOS, ItemRecolectado, recursoNatural } from './terrenoNatural';

export { CANAL_DE_RECURSOS };

/** Lo que la semilla pone en un tile al generar su chunk. */
export type ContenidoNatural = { terreno: Entidad, feature: Entidad | null, item: ItemNatural | null };

/** Una pila que genera la semilla en el suelo (las ramas). Su `idInstancia` también sale de la posición (`idDeItemNatural`). */
export type ItemNatural = { id: IdEntidad, idInstancia: number, cantidad: number };

export function crearChunk ({ cx, cy, cz }: ChunkPos): Chunk {
	const tiles: Tile[][] = [];
	for (let tx = 0; tx < TAMAÑO_CHUNK; tx++) {
		tiles[tx] = [];
		for (let ty = 0; ty < TAMAÑO_CHUNK; ty++) {
			// Solo las coordenadas: la posición recibida puede traer otros campos (un chunk guardado, sus tiles).
			const tile = new Tile({ cx, cy, cz, tx, ty });
			const { terreno, feature, item } = contenidoNatural(tile.posicion);
			tile.terreno = terreno;
			if (feature) {
				tile.feature = feature;
			}
			if (item) {
				tile.agregarItem(new Item(item.id, item.idInstancia, item.cantidad));
			}
			tiles[tx][ty] = tile;
		}
	}
	return new Chunk({ cx, cy, cz }, tiles);
}

/**
 * El terreno, la feature y los items que genera la semilla en esa posición, sin crear el tile: depende solo de la semilla y de la
 * posición, y no consume números aleatorios. El guardado lo usa para saber qué cambió en un chunk (EST-3). Los da el bioma
 * del tile (spec `specs/archivo/29-biomas.md`, BIOT-1), también bajo tierra (SUB-2 de `specs/archivo/63-subsuelo-profundo.md`), donde además están
 * las escaleras naturales (`descensos.ts`).
 */
export function contenidoNatural (posicion: PosicionLocal): ContenidoNatural {
	const { x, y, z } = obtenerGlobal(posicion);
	const azar = RNG.getAleatorioDePosicion(x, y, z, CANAL_DE_RECURSOS);
	const escalera = z > 1 ? escaleraNaturalEn({ x, y, z }) : null;
	const { terreno, feature, item } = escalera ?? recursoNatural(biomaDelTerreno({ x, y, z }), { x, y, z }, azar);
	return {
		terreno: EntidadFactory.obtenerDefinicion(terreno),
		feature: feature ? EntidadFactory.obtenerDefinicion(feature) : null,
		item: item ? { id: item.id as IdEntidad, idInstancia: idDeItemNatural(x, y, z), cantidad: cantidadNatural(item.cantidad, x, y, z) } : null,
	};
}

/**
 * El id de instancia de los items que genera la semilla en esa posición (global). No sale de
 * `ContadorDeInstancias`: dependería del orden en que se generan los chunks, y cargar una partida los vuelve a generar. Es
 * negativo, así nunca choca con los del contador, y distinto en cada tile (a menos de `MITAD_DEL_RANGO` del origen). Solo para la superficie:
 * los biomas del subsuelo no ponen items en el suelo (con la profundidad, el id no entraría en un entero exacto).
 */
function idDeItemNatural (x: number, y: number, z: number): number {
	if (z !== 0) throw new Error(`La semilla no pone items en el subsuelo (${ x }, ${ y }, ${ z })`);
	return -(((x + MITAD_DEL_RANGO) * MITAD_DEL_RANGO * 2) + (y + MITAD_DEL_RANGO) + 1);
}

/** Con 2^25, el id entra en un entero exacto. */
const MITAD_DEL_RANGO = 2 ** 25;

function cantidadNatural (cantidad: ItemRecolectado['cantidad'], x: number, y: number, z: number): number {
	if (typeof cantidad !== 'object') return cantidad ?? 1;
	const { min, max } = cantidad;
	return min + Math.floor(RNG.getAleatorioDePosicion(x, y, z, CANAL_DE_CANTIDADES) * (max - min + 1));
}

/** El de cuántos items hay en el suelo: independiente de si los hay. */
const CANAL_DE_CANTIDADES = 11;
