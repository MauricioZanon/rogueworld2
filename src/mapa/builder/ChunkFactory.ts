import { DatosBioma } from '../../datos/esquemas/biomas';
import Entidad from '../../entidades/Entidad';
import EntidadFactory from '../../entidades/EntidadFactory';
import Item from '../../entidades/Item';
import { IdEntidad } from '../../types/types';
import RNG from '../../utils/RNG/RNG';
import { biomaDelTileEn } from '../biomas/biomas';
import { percentil } from '../biomas/clima';
import Chunk, { TAMAÑO_CHUNK } from '../Chunk';
import { ChunkPos, PosicionLocal, obtenerGlobal } from '../Posicion';
import Tile from '../Tile';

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
 * posición, y no consume números aleatorios. El guardado lo usa para saber qué cambió en un chunk (EST-3). En la
 * superficie, los da el bioma del tile (spec `specs/archivo/29-biomas.md`, BIOT-1); el subsuelo no tiene biomas todavía.
 */
export function contenidoNatural (posicion: PosicionLocal): ContenidoNatural {
	const { x, y, z } = obtenerGlobal(posicion);
	const azar = RNG.getAleatorioDePosicion(x, y, z, CANAL_DE_RECURSOS);
	const { terreno, feature, item } = posicion.cz > 0
		? recursoDelSubsuelo(terrenoSubterraneo(RNG.getNoise(x, y, z)), azar, posicion.cz)
		: delBioma(biomaDelTileEn(x, y), x, y, azar);
	return {
		terreno: EntidadFactory.obtenerDefinicion(terreno),
		feature: feature ? EntidadFactory.obtenerDefinicion(feature) : null,
		item: item ? { id: item.id as IdEntidad, idInstancia: idDeItemNatural(x, y), cantidad: cantidadNatural(item.cantidad, x, y, z) } : null,
	};
}

/**
 * El id de instancia de los items que genera la semilla en esa posición de la superficie (global). No sale de
 * `ContadorDeInstancias`: dependería del orden en que se generan los chunks, y cargar una partida los vuelve a generar. Es
 * negativo, así nunca choca con los del contador, y distinto en cada tile (a menos de `MITAD_DEL_RANGO` del origen).
 */
function idDeItemNatural (x: number, y: number): number {
	return -(((x + MITAD_DEL_RANGO) * MITAD_DEL_RANGO * 2) + (y + MITAD_DEL_RANGO) + 1);
}

/** Con 2^25, el id entra en un entero exacto. */
const MITAD_DEL_RANGO = 2 ** 25;

function cantidadNatural (cantidad: ItemRecolectado['cantidad'], x: number, y: number, z: number): number {
	if (typeof cantidad !== 'object') return cantidad ?? 1;
	const { min, max } = cantidad;
	return min + Math.floor(RNG.getAleatorioDePosicion(x, y, z, CANAL_DE_CANTIDADES) * (max - min + 1));
}

/** El canal de `RNG.getAleatorioDePosicion` de los recursos: independiente de la variación del fondo (canal 0). */
export const CANAL_DE_RECURSOS = 1;
/** El de cuántos items hay en el suelo: independiente de si los hay. */
const CANAL_DE_CANTIDADES = 11;

/** El desvío estándar del ruido de detalle (`RNG.getNoise` / 255, medido): con él se pasa a percentiles. */
const DESVIO_DEL_DETALLE = 0.14;

type ItemRecolectado = NonNullable<NonNullable<DatosBioma['recursos']>[string][number]['item']>;
type Recurso = { terreno: IdEntidad; feature: IdEntidad | null; item: ItemRecolectado | null };

/**
 * El terreno de un tile de la superficie en su bioma: el de la capa de su ruido de detalle (en percentiles, con la escala
 * del bioma) y, con el número del tile (`azar`, de 0 a 1), el recurso de ese terreno: las chances se acumulan en el orden
 * de los datos. Los ids ya se validaron al cargar los biomas.
 */
function delBioma (bioma: DatosBioma, x: number, y: number, azar: number): Recurso {
	const escala = bioma.terreno.escala ?? 1;
	const ruido = percentil(RNG.getNoise(x * escala, y * escala, 0) / 255, DESVIO_DEL_DETALLE);
	const { capas } = bioma.terreno;
	const terreno = (capas.find(({ hasta }) => hasta === undefined || ruido < hasta) ?? capas[capas.length - 1]).id as IdEntidad;
	let acumulado = 0;
	for (const recurso of bioma.recursos?.[terreno] ?? []) {
		acumulado += recurso.chance;
		if (azar < acumulado) {
			return {
				terreno: (recurso.terreno ?? terreno) as IdEntidad,
				feature: (recurso.feature ?? null) as IdEntidad | null,
				item: recurso.item ?? null,
			};
		}
	}
	return { terreno, feature: null, item: null };
}

/**
 * Los recursos del subsuelo (RECG-2 de `specs/archivo/17-herramientas-y-recoleccion.md`), según su terreno y un número de 0 a 1
 * propio del tile (`azar`): son vetas de hierro el 5 % de la pared de piedra (que es poca) y el 0,5 % de la de tierra, y desde el
 * segundo subsuelo (`desde`), un 1,5 % y un 0,15 % de plata (MTL-1 de `specs/archivo/60-materiales-y-equipo.md`). Los
 * de la superficie son de cada bioma (`biomas.json`).
 */
const RECURSOS_DEL_SUBSUELO: Partial<Record<IdEntidad, { hasta: number; terreno: IdEntidad; desde?: number }[]>> = {
	stone_wall: [{ hasta: 0.05, terreno: 'iron_vein' }, { hasta: 0.065, terreno: 'silver_vein', desde: 2 }],
	dirt_wall: [{ hasta: 0.005, terreno: 'iron_vein' }, { hasta: 0.0065, terreno: 'silver_vein', desde: 2 }],
};

function recursoDelSubsuelo (terreno: IdEntidad, azar: number, nivel: number): Recurso {
	const recurso = RECURSOS_DEL_SUBSUELO[terreno]?.filter(({ desde = 1 }) => nivel >= desde).find(({ hasta }) => azar < hasta);
	return { terreno: recurso?.terreno ?? terreno, feature: null, item: null };
}

function terrenoSubterraneo (ruido: number): 'stone_wall' | 'dirt_wall' {
	return ruido > 210 ? 'stone_wall' : 'dirt_wall';
}
