import type { DatosRebrota } from '../datos/esquemas/componentes';
import Definiciones from '../entidades/Definiciones';
import type Entidad from '../entidades/Entidad';
import type { IdEntidad } from '../types/types';
import { Estacion, estacionEn, finDelDiaDeJuego, MS_POR_DIA_DE_JUEGO, msEnEstaciones, msHastaElFinDeLaEstacion, proximaEstacion } from '../utils/tiempo/calendario';
import { Tiempo } from '../utils/tiempo/Tiempo';
import type Chunk from './Chunk';
import { mediaDelDia } from './invierno';
import { RegistroDeRebrotes } from './registroDeRebrotes';
import type Tile from './Tile';

/**
 * Las plantas vuelven a dar (spec `specs/archivo/53-renovacion-del-mundo.md`, punto 1): una feature con `rebrota` (un arbusto cosechado)
 * vuelve a ser la de `a` cuando, desde que el tile cambió a ella (`Tile.cambioEn`), pasaron `dias` días de sus estaciones. Nada corre
 * mientras el chunk no está cargado: se calcula al cargarlo (`Mapa.obtenerChunk`) y, en los cargados, cada hora de juego (el
 * `EventManager`). No usa el `RNG`.
 *
 * Los cultivos (spec `specs/archivo/55-agricultura-y-conservacion.md`, AGR-2) crecen igual, una etapa tras otra (`crece`), salvo que un día
 * de helada los mate.
 */

/** Lo que queda de un cultivo que mató una helada. */
const CULTIVO_MUERTO: IdEntidad = 'dead_crop';
/** La media del día bajo la que muere un cultivo que no dice otra (`crece.helada`). */
export const UMBRAL_DE_HELADA = 0;

/** Cómo cambia sola la feature: rebrota o crece. */
export function cicloDe(feature: Entidad | null | undefined): DatosRebrota | undefined {
	return feature?.rebrota ?? feature?.crece;
}

/**
 * Los días (con decimales) entre las dos fechas que caen en esas estaciones (RNR-3): los que creció una planta. Sin estaciones, todos.
 */
export function diasDeCrecimiento(desde: number, hasta: number, estaciones?: readonly Estacion[]): number {
	return msEnEstaciones(desde, hasta, estaciones) / MS_POR_DIA_DE_JUEGO;
}

/** Los días de crecimiento que le faltan a la feature del tile para volver a dar o pasar de etapa, o `null` si no rebrota ni crece. */
export function diasParaRebrotar(tile: Tile, ahora = Tiempo.obtenerTranscurrido()): number | null {
	const ciclo = cicloDe(tile.feature);
	if (!ciclo || tile.cambioEn === undefined) return null;
	return Math.max(0, ciclo.dias - diasDeCrecimiento(tile.cambioEn, ahora, ciclo.estaciones));
}

/**
 * Si la planta no crece ahora (estamos fuera de sus estaciones), la próxima estación en que crece; si crece, `null`. Para decir
 * `It won't bear berries until spring.` (RNU-1).
 */
export function estacionEnQueVuelveACrecer(tile: Tile, ahora = Tiempo.obtenerTranscurrido()): Estacion | null {
	const estaciones = cicloDe(tile.feature)?.estaciones;
	if (!estaciones || msEnEstaciones(ahora, ahora + 1, estaciones) > 0) return null;
	return proximaEstacion(estaciones, ahora);
}

/**
 * Los ms de juego que faltan para que la feature del tile vuelva a dar o pase de etapa, contando que solo crece en sus estaciones (RNU-1),
 * o `null` si no rebrota ni crece.
 */
export function msHastaRebrotar(tile: Tile, ahora = Tiempo.obtenerTranscurrido()): number | null {
	const falta = diasParaRebrotar(tile, ahora);
	return falta === null ? null : msDeCrecimiento(falta, cicloDe(tile.feature).estaciones, ahora);
}

/**
 * Los ms de juego que faltan para que el cultivo del tile madure: lo de su etapa y las que siguen (AGRU-2), o `null` si no es un cultivo
 * creciendo.
 */
export function msHastaMadurar(tile: Tile, ahora = Tiempo.obtenerTranscurrido()): number | null {
	if (!tile.feature?.crece) return null;
	let momento = ahora + msHastaRebrotar(tile, ahora);
	let etapa = Definiciones.obtener(tile.feature.crece.a);
	while (etapa.crece) {
		momento += msDeCrecimiento(etapa.crece.dias, etapa.crece.estaciones, momento);
		etapa = Definiciones.obtener(etapa.crece.a);
	}
	return momento - ahora;
}

/** Los ms de juego desde `desde` hasta que pasen esos días de esas estaciones (todas, sin ellas). */
function msDeCrecimiento(dias: number, estaciones: readonly Estacion[] | undefined, desde: number): number {
	let restante = dias * MS_POR_DIA_DE_JUEGO;
	let momento = desde;
	// Como mucho un año y un poco: en cada vuelta, una estación entera (o lo que falta de la de ahora).
	for (let vuelta = 0; vuelta < 6 && restante > 0; vuelta++) {
		const fin = momento + msHastaElFinDeLaEstacion(momento);
		if (!estaciones || estaciones.includes(estacionEn(momento))) {
			const crece = Math.min(restante, fin - momento);
			restante -= crece;
			if (restante <= 0) return momento + crece - desde;
		}
		momento = fin;
	}
	return momento - desde;
}

/**
 * Vuelve a crecer la feature del tile si ya pasaron sus días (RNR-3); un cultivo pasa todas las etapas que le tocan, cada una desde que
 * terminó la anterior, o muere en la primera helada (AGR-2). Devuelve si cambió.
 */
export function rebrotar(tile: Tile, ahora = Tiempo.obtenerTranscurrido()): boolean {
	let cambio = false;
	for (let ciclo = cicloDe(tile.feature); ciclo && tile.cambioEn !== undefined; ciclo = cicloDe(tile.feature)) {
		const { crece } = tile.feature;
		const falta = diasParaRebrotar(tile, ahora);
		const termino = falta > 0 ? ahora : Math.min(ahora, Math.round(tile.cambioEn + msDeCrecimiento(ciclo.dias, ciclo.estaciones, tile.cambioEn)));
		if (crece && huboHelada(tile, termino, crece.helada ?? UMBRAL_DE_HELADA)) {
			tile.feature = Definiciones.obtener(CULTIVO_MUERTO);
			return true;
		}
		if (falta > 0) return cambio;
		tile.feature = Definiciones.obtener(ciclo.a);
		// El setter cuenta desde ahora: la etapa que sigue empezó cuando terminó esta.
		if (tile.cambioEn !== undefined) tile.cambioEn = termino;
		cambio = true;
	}
	return cambio;
}

/**
 * Si algún día desde que el tile cambió hasta `hasta` tuvo la media bajo `umbral` (AGR-2). Cuentan todos los días, también los de las estaciones
 * en que no crece: el invierno mata lo que quedó sin cosechar. Bajo tierra no hay heladas.
 */
function huboHelada({ posicion, cambioEn }: Tile, hasta: number, umbral: number): boolean {
	if (posicion.cz !== 0) return false;
	for (let momento = cambioEn; momento < hasta; momento = finDelDiaDeJuego(momento)) {
		if (mediaDelDia(posicion, momento) < umbral) return true;
	}
	return false;
}

/** Si la helada mataría al cultivo del tile en lo que le falta para madurar, según lo que suele hacer (AGRU-2). */
export function correRiesgoDeHelada(tile: Tile, ahora = Tiempo.obtenerTranscurrido()): boolean {
	const falta = msHastaMadurar(tile, ahora);
	if (falta === null || tile.posicion.cz !== 0) return false;
	const umbral = tile.feature.crece.helada ?? UMBRAL_DE_HELADA;
	for (let momento = ahora; momento < ahora + falta; momento = finDelDiaDeJuego(momento)) {
		if (mediaDelDia(tile.posicion, momento) < umbral) return true;
	}
	return false;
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
