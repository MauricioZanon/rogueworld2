import { Locacion, locacionDeLaRegion } from '../../mapa/locaciones/locaciones';
import { claveDeRegion, regionDe, RegionPos } from '../../mapa/locaciones/regiones';
import Mapa from '../../mapa/Mapa';
import { ChunkPos, obtenerGlobal, obtenerLocal } from '../../mapa/Posicion';
import type Entidad from '../Entidad';
import { claveDeChunk } from './descubiertos';
import { presentacionDe } from './variantes';

/**
 * Lo que el jugador conoce del mundo (spec `specs/archivo/33-mapa-del-mundo.md`, punto 2): los chunks que exploró y las locaciones que visitó salen de
 * la memoria del FOV (`visionComp.memoria`, que ya se guarda); las de oídas, de sus rumores (`actor.rumores`). Nada de esto
 * consume el `RNG` ni genera chunks.
 */

/** A cuántos tiles del centro de una locación (Chebyshev, en la superficie) tiene que haber visto algo para conocerla. */
export const RADIO_PARA_DESCUBRIR = 6;

export type EstadoDeLocacion = 'visitada' | 'rumor';
export type LocacionConocida = { locacion: Locacion, estado: EstadoDeLocacion };

export { claveDeChunk };

/** Los chunks de ese nivel de los que el actor recuerda algún tile, por clave (`claveDeChunk`), con cuántos (MAPC-1). */
export function chunksExplorados(actor: Entidad, cz: number): Map<string, number> {
	const explorados = new Map<string, number>();
	actor.visionComp?.memoria?.forEach((_simbolo, tile) => {
		const { posicion } = tile;
		if (posicion.cz !== cz) return;
		const clave = claveDeChunk(posicion);
		explorados.set(clave, (explorados.get(clave) ?? 0) + 1);
	});
	return explorados;
}

/** Si el actor recuerda algún tile del chunk (MAPC-1). No lo genera. */
export function estaExplorado(actor: Entidad, chunk: ChunkPos): boolean {
	const memoria = actor.visionComp?.memoria;
	if (!memoria?.size || !Mapa.existeChunk(chunk)) return false;
	return Mapa.obtenerChunk(chunk).obtenerTiles().some((tile) => memoria.has(tile));
}

/**
 * Si el actor recuerda algún tile de la superficie a `RADIO_PARA_DESCUBRIR` tiles o menos del centro de la locación (MAPC-2).
 * No genera chunks: los de un chunk que no existe no se recuerdan.
 */
export function fueVisitada(actor: Entidad, locacion: Locacion): boolean {
	const memoria = actor.visionComp?.memoria;
	if (!memoria?.size) return false;
	const centro = obtenerGlobal(locacion.centro);
	for (let dx = -RADIO_PARA_DESCUBRIR; dx <= RADIO_PARA_DESCUBRIR; dx++) {
		for (let dy = -RADIO_PARA_DESCUBRIR; dy <= RADIO_PARA_DESCUBRIR; dy++) {
			const posicion = obtenerLocal({ x: centro.x + dx, y: centro.y + dy, z: 0 });
			if (Mapa.existeChunk(posicion) && memoria.has(Mapa.obtenerTile(posicion))) return true;
		}
	}
	return false;
}

/** Si el actor oyó hablar de la locación de esa región. */
export function oyoHablarDe(actor: Entidad, region: RegionPos): boolean {
	return !!actor.rumores?.some(({ rx, ry }) => rx === region.rx && ry === region.ry);
}

/** Agrega la región a los rumores del actor, si no estaba. Devuelve si la agregó. */
export function anotarRumor(actor: Entidad, region: RegionPos): boolean {
	if (oyoHablarDe(actor, region)) return false;
	actor.rumores = [...(actor.rumores ?? []), { rx: region.rx, ry: region.ry }];
	return true;
}

/**
 * Las locaciones que el actor conoce (MAPC-4): las visitadas (buscadas en las regiones de los chunks explorados de la
 * superficie) y después las de oídas que no visitó, sin repetir.
 */
export function locacionesConocidas(actor: Entidad): LocacionConocida[] {
	const conocidas: LocacionConocida[] = [];
	const vistas = new Set<string>();
	const regiones = new Map<string, RegionPos>();
	actor.visionComp?.memoria?.forEach((_simbolo, { posicion }) => {
		if (posicion.cz !== 0) return;
		const region = regionDe(posicion);
		regiones.set(claveDeRegion(region), region);
	});
	regiones.forEach((region, clave) => {
		const locacion = locacionDeLaRegion(region);
		if (locacion && fueVisitada(actor, locacion)) {
			conocidas.push({ locacion, estado: 'visitada' });
			vistas.add(clave);
		}
	});
	actor.rumores?.forEach((region) => {
		const clave = claveDeRegion(region);
		const locacion = locacionDeLaRegion(region);
		if (!locacion || vistas.has(clave)) return;
		conocidas.push({ locacion, estado: 'rumor' });
		vistas.add(clave);
	});
	return conocidas;
}

/** Si el actor conoce la locación, visitada o de oídas. */
export function conoceLaLocacion(actor: Entidad, locacion: Locacion): boolean {
	return oyoHablarDe(actor, locacion.region) || fueVisitada(actor, locacion);
}

/** Cuántas locaciones de una entrada de la enciclopedia conoce el actor: en cuántas estuvo y de cuántas más oyó hablar. */
export type LocacionesDeLaEntrada = { visitadas: number, rumores: number };

/**
 * Las entradas de la pestaña Places de la enciclopedia: las locaciones que conoce (`locacionesConocidas`), por el id con que
 * se le muestran (`presentacionDe`: el de la variante, si sabe cuál es; si no, el de su tipo), con cuántas de cada una.
 */
export function entradasDeLocaciones(actor: Entidad | null): Map<string, LocacionesDeLaEntrada> {
	const entradas = new Map<string, LocacionesDeLaEntrada>();
	if (!actor) return entradas;
	locacionesConocidas(actor).forEach(({ locacion, estado }) => {
		const { id } = presentacionDe(locacion, actor);
		const entrada = entradas.get(id) ?? { visitadas: 0, rumores: 0 };
		if (estado === 'visitada') entrada.visitadas++;
		else entrada.rumores++;
		entradas.set(id, entrada);
	});
	return entradas;
}
