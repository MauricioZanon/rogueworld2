import { PezDelBioma } from '../../datos/esquemas/biomas';
import RNG from '../../utils/RNG/RNG';
import { esDeNoche, estacionEn, horaDelDia, MS_POR_DIA_DE_JUEGO } from '../../utils/tiempo/calendario';
import { Tiempo } from '../../utils/tiempo/Tiempo';
import { biomaDelTile } from '../biomas/biomas';
import { TAMAÑO_CHUNK } from '../Chunk';
import { versionDelTerreno } from '../chunksCargados';
import Mapa from '../Mapa';
import { ChunkPos, toString } from '../Posicion';
import type Tile from '../Tile';
import { RegistroDePesca } from './registroDePesca';

/**
 * Los peces de cada agua (spec `specs/archivo/67-pesca-y-botes.md`, punto 1): un número por chunk, no actores. Cuántos tiene salen de la posición, del
 * bioma de su agua (`pesca` en `biomas.json`) y de cuánta agua hay; pescar lo baja y vuelve de a uno por día. Se calcula por fecha: nada
 * corre en los chunks descargados. No consume el `RNG`.
 */

/** El canal de `RNG.getAleatorioDePosicion` de la pesca: cuántos peces hay y lo que cae en una nasa. */
export const CANAL_DE_PESCA = 19;
/** Cuántos peces vuelven por día, en cualquier estación, hasta la población entera. */
export const PECES_POR_DIA = 1;
/** Con menos tiles de agua que estos, un chunk no tiene peces: un charco. */
export const AGUA_MINIMA = 8;

const TILES_POR_CHUNK = TAMAÑO_CHUNK * TAMAÑO_CHUNK;

/** Si en el terreno del tile (el de verdad: debajo del hielo hay peces igual) puede haber peces. Un pasaje inundado no tiene superficie. */
export function esAgua({ terreno }: Tile): boolean {
	return !!terreno?.flags.has('AGUA') && !terreno.sumergido;
}

/** Si el agua del tile es profunda (HIE-4): no se hace pie, aunque ahora esté helada. */
export function esAguaProfunda(tile: Tile): boolean {
	return esAgua(tile) && tile.terreno.flags.has('INTRANSITABLE');
}

/** Las poblaciones enteras ya calculadas: valen mientras no cambie un terreno ni los chunks cargados. */
const enteras: { version: number, semilla: string, porChunk: Map<string, number> } = { version: -1, semilla: '', porChunk: new Map() };

/**
 * Cuántos peces tiene el chunk sin que nadie pesque (PEZ-2): un número del rango de cada bioma, el mismo siempre, por la parte del chunk
 * que es agua de ese bioma. Con menos de `AGUA_MINIMA` tiles de agua con peces, ninguno.
 */
export function poblacionEntera({ cx, cy, cz }: ChunkPos): number {
	// Antes que la versión: cargar el chunk la cambia.
	const chunk = Mapa.obtenerChunk({ cx, cy, cz });
	const semilla = String(RNG.obtenerSemilla());
	if (enteras.version !== versionDelTerreno() || enteras.semilla !== semilla) {
		enteras.version = versionDelTerreno();
		enteras.semilla = semilla;
		enteras.porChunk.clear();
	}
	const clave = toString({ cx, cy, cz });
	let entera = enteras.porChunk.get(clave);
	if (entera === undefined) {
		const numero = RNG.getAleatorioDePosicion(cx, cy, cz, CANAL_DE_PESCA);
		let conPeces = 0;
		let suma = 0;
		chunk.obtenerTiles().filter(esAgua).forEach((tile) => {
			const { pesca } = biomaDelTile(tile.posicion);
			if (!pesca) return;
			const { min, max } = pesca.poblacion;
			conPeces++;
			suma += min + Math.floor(numero * (max - min + 1));
		});
		entera = conPeces < AGUA_MINIMA ? 0 : Math.max(1, Math.round(suma / TILES_POR_CHUNK));
		enteras.porChunk.set(clave, entera);
	}
	return entera;
}

/** Cuántos peces quedan en el chunk en esa fecha (PEZ-2). Si volvieron todos, deja de estar en el registro (PEZ-3). */
export function peces(chunk: ChunkPos, ahora = Tiempo.obtenerTranscurrido()): number {
	const entera = poblacionEntera(chunk);
	const pescado = RegistroDePesca.obtener(chunk);
	if (!pescado) return entera;
	const quedan = pescado.quedan + (diasDesde(pescado.desde, ahora) * PECES_POR_DIA);
	if (quedan < entera) return quedan;
	RegistroDePesca.olvidar(chunk);
	return entera;
}

/** Saca un pez del chunk en esa fecha. Devuelve si había. */
export function sacarPez(chunk: ChunkPos, ahora = Tiempo.obtenerTranscurrido()): boolean {
	const quedan = peces(chunk, ahora);
	if (quedan <= 0) return false;
	const desde = RegistroDePesca.obtener(chunk)?.desde;
	// Sigue contando desde el último día entero: pescar de nuevo no demora a los que ya estaban por volver.
	RegistroDePesca.fijar(chunk, quedan - 1, desde === undefined ? ahora : desde + (diasDesde(desde, ahora) * MS_POR_DIA_DE_JUEGO));
	return true;
}

function diasDesde(desde: number, ahora: number): number {
	return Math.max(0, Math.floor((ahora - desde) / MS_POR_DIA_DE_JUEGO));
}

/** La parte de la población (de 0 a 1) que queda en el chunk. */
export function parteQueQueda(chunk: ChunkPos, ahora = Tiempo.obtenerTranscurrido()): number {
	const entera = poblacionEntera(chunk);
	return entera > 0 ? peces(chunk, ahora) / entera : 0;
}

/**
 * Los peces del bioma del tile que pican en esa fecha (PEZ-4 y PEZ-5): los que aceptan la estación (bajo tierra no hay), la hora y la profundidad.
 * `profunda`: desde una balsa se pesca en lo profundo aunque no lo sea. No mira cuántos quedan.
 */
export function especiesEn(tile: Tile, ahora = Tiempo.obtenerTranscurrido(), profunda = esAguaProfunda(tile)): PezDelBioma[] {
	if (!esAgua(tile)) return [];
	const bajoTierra = tile.posicion.cz > 0;
	const deNoche = esDeNoche(horaDelDia(ahora));
	return (biomaDelTile(tile.posicion).pesca?.especies ?? []).filter(({ estaciones, horas, soloProfunda }) => (
		(bajoTierra || !estaciones || estaciones.includes(estacionEn(ahora)))
			&& (bajoTierra || !horas || (horas === 'noche') === deNoche)
			&& (!soloProfunda || profunda)
	));
}
