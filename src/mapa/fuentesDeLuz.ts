import type Entidad from '../entidades/Entidad';
import { ChunkPos, toString } from './Posicion';
import type Tile from './Tile';

/**
 * El radio más grande que puede tener una luz (lo validan los esquemas): el cálculo de la luz busca fuentes hasta esa
 * distancia de lo que ilumina.
 */
export const RADIO_MAXIMO_DE_LUZ = 10;

/**
 * Dónde hay luz en el mundo (spec `specs/archivo/16-luz-y-fuego.md`, LUZ-2), para no recorrer los tiles buscándola: los tiles con una
 * feature que da luz (la fogata, el fuego), por chunk, y los actores que llevan una luz encendida. Los tiles se
 * registran solos (el setter de `Tile.feature`); los portadores, con `actualizarPortador` (ver `entidades/luces.ts`).
 *
 * También cuenta los cambios de la luz (`version`): cambia al poner o quitar una feature de luz, al encender o apagar
 * una luz que se lleva, al moverse quien la lleva y al cambiar la opacidad de un terreno (una puerta). El FOV del
 * jugador se recalcula si cambió (`refrescarVisionSiCambioLaLuz` en `FOV.ts`). Sin dependencias, para que `Tile` lo
 * importe.
 */
export namespace FuentesDeLuz {

	const features = new Map<string, Set<Tile>>();
	const portadores = new Set<Entidad>();
	let version = 0;

	/** Cuenta los cambios de la luz: si es otra que la de un cálculo, la luz pudo cambiar desde entonces. */
	export function obtenerVersion(): number {
		return version;
	}

	export function marcarCambio(): void {
		version++;
	}

	/** Lo llama el setter de `Tile.feature`: registra o quita el tile si la feature nueva o la anterior dan luz. */
	export function alCambiarFeature(tile: Tile, anterior: Entidad | null, nueva: Entidad | null): void {
		if (!anterior?.luzComp && !nueva?.luzComp) return;
		const clave = toString(tile.posicion);
		if (nueva?.luzComp) {
			const tiles = features.get(clave) ?? new Set<Tile>();
			tiles.add(tile);
			features.set(clave, tiles);
		} else {
			features.get(clave)?.delete(tile);
		}
		marcarCambio();
	}

	/** Los tiles del chunk con una feature que da luz. */
	export function featuresEn(chunk: ChunkPos): Iterable<Tile> {
		return features.get(toString(chunk)) ?? [];
	}

	/**
	 * Olvida los tiles con luz del chunk: lo llama `Mapa` al descargarlo (el chunk que se vuelva a generar los registra de
	 * nuevo). No cuenta como un cambio de la luz: un chunk descargado está lejos del jugador, más que `RADIO_MAXIMO_DE_LUZ`.
	 */
	export function olvidarChunk(chunk: ChunkPos): void {
		features.delete(toString(chunk));
	}

	/** Registra (o quita) al actor como portador de una luz encendida. Si cambió algo, la luz cambió. */
	export function actualizarPortador(actor: Entidad, llevaLuz: boolean): void {
		if (llevaLuz === portadores.has(actor)) return;
		if (llevaLuz) {
			portadores.add(actor);
		} else {
			portadores.delete(actor);
		}
		marcarCambio();
	}

	export function esPortador(actor: Entidad): boolean {
		return portadores.has(actor);
	}

	/** Los actores que llevan una luz encendida, estén donde estén (quien los usa mira si siguen en el mapa). */
	export function obtenerPortadores(): Entidad[] {
		return [...portadores];
	}

	/** Olvida todo: lo llama `Mapa.reiniciar`. */
	export function reiniciar(): void {
		features.clear();
		portadores.clear();
		marcarCambio();
	}

}
