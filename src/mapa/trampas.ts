import type { DatosLazo } from '../datos/esquemas/componentes';
import Definiciones from '../entidades/Definiciones';
import type Entidad from '../entidades/Entidad';
import EntidadFactory from '../entidades/EntidadFactory';
import type { IdEntidad } from '../types/types';
import { EventManager } from '../utils/event-manager/eventManager';
import { Eventos } from '../utils/eventos/Eventos';
import RNG from '../utils/RNG/RNG';
import { Tiempo } from '../utils/tiempo/Tiempo';
import type Chunk from './Chunk';
import { alCargarUnChunk } from './chunksCargados';
import Mapa from './Mapa';
import { distanciaEntre, obtenerGlobal, toString } from './Posicion';
import { RegistroDeRebrotes } from './registroDeRebrotes';
import type Tile from './Tile';

/**
 * Los lazos (spec `specs/archivo/56-refugio-y-base.md`, TRP-1 y TRP-2): atrapan solos, sin que el jugador esté. Como las plantas que rebrotan, se
 * calculan por fecha (`Tile.cambioEn`: hasta cuándo se revisó) al cargar el chunk y, en los cargados, cada hora de juego. No usan la
 * secuencia del `RNG`: cada tirada depende de la posición y de la hora.
 */

/** El canal de `RNG.getAleatorioDePosicion` de las tiradas de los lazos. */
export const CANAL_DEL_LAZO = 13;
/** A menos de esta distancia de un lazo que atrapó algo, el jugador se entera aunque no lo vea (REFI-3). */
export const DISTANCIA_DEL_AVISO = 10;

const MS_POR_HORA = 3_600_000;

/** El número (de 0 a 1) de la tirada del lazo en ese momento: atrapa si es menor que su `chance`. */
export function tiradaDelLazo(tile: Tile, momento: number): number {
	const { x, y } = obtenerGlobal(tile.posicion);
	return RNG.getAleatorioDePosicion(x, y, Math.floor(momento / MS_POR_HORA), CANAL_DEL_LAZO);
}

/** Los animales vivos de la especie que son de la zona del tile (su `origen` es ese chunk), activos o dormidos. */
function presasDeLaZona(tile: Tile, presa: string): Entidad[] {
	const zona = toString(tile.posicion);
	return EventManager.obtenerActores().filter((actor) => actor.id === presa && actor.origen === zona && !!actor.aiComp?.estaActivo && !!actor.posicion);
}

/** El que cae: el más cercano al lazo de los que el jugador no ve, para que ninguno desaparezca a la vista; si los ve a todos, el más cercano. */
function elegirPresa(tile: Tile, presas: Entidad[]): Entidad {
	const visibles = new Set([...(EventManager.obtenerJugador()?.visionComp?.tilesVisibles ?? [])].map(({ actor }) => actor));
	const sinVer = presas.filter((presa) => !visibles.has(presa));
	return (sinVer.length ? sinVer : presas)
		.reduce((mejor, presa) => (distanciaEntre(presa.posicion, tile.posicion) < distanciaEntre(mejor.posicion, tile.posicion) ? presa : mejor));
}

/** El lazo atrapa al animal en ese momento: lo saca del mundo, deja su cadáver en el tile y queda disparado. */
function atrapar(tile: Tile, { queda }: DatosLazo, presa: Entidad, momento: number): void {
	Mapa.sacarSinCargar(presa);
	presa.aiComp.estaActivo = false;
	EventManager.quitar(presa);
	tile.feature = Definiciones.obtener(queda);
	// Desde cuándo está disparado; queda anotado hasta que el jugador se entera.
	tile.cambioEn = momento;
	const cadaver = EntidadFactory.crearItem(presa.cadaver as IdEntidad);
	// Se pudre desde que cayó, no desde que se revisó.
	if (cadaver.revisadoEn !== undefined) cadaver.revisadoEn = momento;
	tile.agregarItem(cadaver);
}

/**
 * Revisa el lazo del tile (TRP-2): por cada `horas` que pasaron desde la última vez, si en su chunk hay vivos de la especie, una tirada. Devuelve si
 * atrapó a uno.
 */
export function revisarLazo(tile: Tile, ahora = Tiempo.obtenerTranscurrido()): boolean {
	const lazo = tile.feature?.lazo;
	if (!lazo || tile.cambioEn === undefined) return false;
	const periodo = lazo.horas * MS_POR_HORA;
	while (tile.cambioEn + periodo <= ahora) {
		tile.cambioEn += periodo;
		if (tiradaDelLazo(tile, tile.cambioEn) >= lazo.chance) continue;
		const presas = presasDeLaZona(tile, lazo.presa);
		if (!presas.length) continue;
		atrapar(tile, lazo, elegirPresa(tile, presas), tile.cambioEn);
		return true;
	}
	return false;
}

/** Revisa los lazos de los chunks cargados: lo llama el `EventManager` cada hora de juego. */
export function revisarLazosCargados(ahora = Tiempo.obtenerTranscurrido()): void {
	RegistroDeRebrotes.todos().forEach((tile) => revisarLazo(tile, ahora));
}

/**
 * Le avisa al jugador de los lazos que atraparon algo desde la última vez (REFI-3): si ve el tile o está a menos de `DISTANCIA_DEL_AVISO`, emite
 * `lazoAtrapo`, una sola vez por animal. Lo llama el `EventManager` al terminar su turno.
 */
export function avisarDeLosLazos(jugador: Entidad): void {
	RegistroDeRebrotes.todos().forEach((tile) => {
		if (!tile.feature?.rearma || tile.cambioEn === undefined) return;
		if (!jugador.visionComp?.tilesVisibles?.has(tile) && distanciaEntre(jugador.posicion, tile.posicion) >= DISTANCIA_DEL_AVISO) return;
		tile.olvidarElCambio();
		const { lazo } = Definiciones.obtener(tile.feature.rearma);
		Eventos.emitir('lazoAtrapo', { tile, presa: Definiciones.obtener(lazo.presa) });
	});
}

/** Los del chunk que se acaba de cargar, con sus actores ya en sus tiles. */
alCargarUnChunk((chunk: Chunk) => chunk.obtenerTiles().forEach((tile) => revisarLazo(tile)));
