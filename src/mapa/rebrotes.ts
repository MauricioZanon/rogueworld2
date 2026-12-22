import Definiciones from '../entidades/Definiciones';
import { Estacion, estacionEn, MS_POR_DIA_DE_JUEGO, msEnEstaciones, msHastaElFinDeLaEstacion, proximaEstacion } from '../utils/tiempo/calendario';
import { Tiempo } from '../utils/tiempo/Tiempo';
import type Chunk from './Chunk';
import { RegistroDeRebrotes } from './registroDeRebrotes';
import type Tile from './Tile';

/**
 * Las plantas vuelven a dar (spec `specs/archivo/53-renovacion-del-mundo.md`, punto 1): una feature con `rebrota` (un arbusto cosechado)
 * vuelve a ser la de `a` cuando, desde que el tile cambió a ella (`Tile.cambioEn`), pasaron `dias` días de sus estaciones. Nada corre
 * mientras el chunk no está cargado: se calcula al cargarlo (`Mapa.obtenerChunk`) y, en los cargados, cada hora de juego (el
 * `EventManager`). No usa el `RNG`.
 */

/**
 * Los días (con decimales) entre las dos fechas que caen en esas estaciones (RNR-3): los que creció una planta. Sin estaciones, todos.
 */
export function diasDeCrecimiento(desde: number, hasta: number, estaciones?: readonly Estacion[]): number {
	return msEnEstaciones(desde, hasta, estaciones) / MS_POR_DIA_DE_JUEGO;
}

/** Los días de crecimiento que le faltan a la feature del tile para volver a dar, o `null` si no rebrota. */
export function diasParaRebrotar(tile: Tile, ahora = Tiempo.obtenerTranscurrido()): number | null {
	const rebrota = tile.feature?.rebrota;
	if (!rebrota || tile.cambioEn === undefined) return null;
	return Math.max(0, rebrota.dias - diasDeCrecimiento(tile.cambioEn, ahora, rebrota.estaciones));
}

/**
 * Si la planta no crece ahora (estamos fuera de sus estaciones), la próxima estación en que crece; si crece, `null`. Para decir
 * `It won't bear berries until spring.` (RNU-1).
 */
export function estacionEnQueVuelveACrecer(tile: Tile, ahora = Tiempo.obtenerTranscurrido()): Estacion | null {
	const estaciones = tile.feature?.rebrota?.estaciones;
	if (!estaciones || msEnEstaciones(ahora, ahora + 1, estaciones) > 0) return null;
	return proximaEstacion(estaciones, ahora);
}

/**
 * Los ms de juego que faltan para que la feature del tile vuelva a dar, contando que solo crece en sus estaciones (RNU-1), o `null`
 * si no rebrota.
 */
export function msHastaRebrotar(tile: Tile, ahora = Tiempo.obtenerTranscurrido()): number | null {
	const falta = diasParaRebrotar(tile, ahora);
	if (falta === null) return null;
	const estaciones = tile.feature.rebrota.estaciones;
	let restante = falta * MS_POR_DIA_DE_JUEGO;
	let momento = ahora;
	// Como mucho un año y un poco: en cada vuelta, una estación entera (o lo que falta de la de ahora).
	for (let vuelta = 0; vuelta < 6 && restante > 0; vuelta++) {
		const fin = momento + msHastaElFinDeLaEstacion(momento);
		if (!estaciones || estaciones.includes(estacionEn(momento))) {
			const crece = Math.min(restante, fin - momento);
			restante -= crece;
			if (restante <= 0) return momento + crece - ahora;
		}
		momento = fin;
	}
	return momento - ahora;
}

/** Vuelve a crecer la feature del tile si ya pasaron sus días (RNR-3). Devuelve si cambió. */
export function rebrotar(tile: Tile, ahora = Tiempo.obtenerTranscurrido()): boolean {
	const falta = diasParaRebrotar(tile, ahora);
	if (falta === null || falta > 0) return false;
	tile.feature = Definiciones.obtener(tile.feature.rebrota.a);
	return true;
}

/** Rebrotan las de los chunks cargados (RNR-4): lo llama el `EventManager` cada hora de juego. */
export function rebrotarCargados(ahora = Tiempo.obtenerTranscurrido()): void {
	RegistroDeRebrotes.todos().forEach((tile) => rebrotar(tile, ahora));
}

/** Rebrotan las del chunk que se acaba de cargar, con lo guardado (RNR-4): lo llama `Mapa.obtenerChunk`. */
export function rebrotarChunk(chunk: Chunk, ahora = Tiempo.obtenerTranscurrido()): void {
	chunk.obtenerTiles().forEach((tile) => {
		if (tile.cambioEn !== undefined) rebrotar(tile, ahora);
	});
}
