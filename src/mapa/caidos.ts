import { dejarConVida } from '../entidades/cuerpo';
import { descubrirRasgo } from '../entidades/enciclopedia/descubrirRasgo';
import type Entidad from '../entidades/Entidad';
import EntidadFactory from '../entidades/EntidadFactory';
import { itemsEquipados, ranuraDe, sacarEquipo } from '../entidades/equipo';
import type Item from '../entidades/Item';
import { MS_POR_TURNO, TURNOS_PARA_LEVANTARSE, VIDA_AL_LEVANTARSE } from '../entidades/rasgos';
import type { IdEntidad } from '../types/types';
import { EventManager } from '../utils/event-manager/eventManager';
import { Eventos } from '../utils/eventos/Eventos';
import { Tiempo } from '../utils/tiempo/Tiempo';
import type Chunk from './Chunk';
import { alCargarUnChunk } from './chunksCargados';
import { sonIguales } from './Posicion';
import { RegistroDeCaidos } from './registroDeCaidos';
import type Tile from './Tile';

/**
 * Las criaturas que se levantan de su cadáver (spec `specs/archivo/61-criaturas.md`, CRR-4: el trol del pantano). El cadáver guarda quién era y cuándo
 * se levanta; si para entonces sigue entero, vuelve en su tile. No usa el `RNG`.
 */

/** Deja anotado en el cadáver que esa criatura se va a levantar de él. Lo llama `Morir` antes de ponerlo en el tile. */
export function marcarCaido(cadaver: Item, criatura: Entidad, ahora = Tiempo.obtenerTranscurrido()): void {
	cadaver.seLevantaEn = ahora + (TURNOS_PARA_LEVANTARSE * MS_POR_TURNO);
	cadaver.quienSeLevanta = criatura.id;
}

/** Los cadáveres del tile que se van a levantar. */
export function caidosEn(tile: Tile): Item[] {
	return tile.items.filter((item) => item.seLevantaEn !== undefined);
}

/** Quema los cadáveres del tile que se iban a levantar: quedan, pero ya no se levantan. Devuelve si había alguno. */
export function quemarCaidos(tile: Tile): boolean {
	const caidos = caidosEn(tile);
	caidos.forEach((cadaver) => {
		cadaver.seLevantaEn = undefined;
		cadaver.quienSeLevanta = undefined;
		Eventos.emitir('cadaverQuemado', { tile, cadaver });
	});
	RegistroDeCaidos.quitar(tile);
	return caidos.length > 0;
}

/** Si el jugador lo está carneando ahora: mientras tanto no se levanta. */
function loCarnean(tile: Tile, cadaver: Item): boolean {
	const actividad = EventManager.obtenerJugador()?.actividad;
	return actividad?.id === 'recolectar' && actividad.pausa === undefined && actividad.recurso === cadaver.id && !!actividad.origen && sonIguales(actividad.origen, tile.posicion);
}

/** La criatura vuelve en el tile del cadáver, que desaparece, con parte de su vida y sin nada encima (lo que llevaba quedó en el suelo). */
function levantar(tile: Tile, cadaver: Item): void {
	const actor = EntidadFactory.crearEntidad(cadaver.quienSeLevanta as IdEntidad);
	tile.quitarItem(cadaver);
	itemsEquipados(actor).forEach((item) => sacarEquipo(actor, ranuraDe(item)));
	actor.inventarioComp?.items.splice(0);
	dejarConVida(actor, VIDA_AL_LEVANTARSE);
	tile.actor = actor;
	Eventos.emitir('seLevanta', { actor, tile });
	descubrirRasgo(actor, 'seLevanta');
}

/**
 * Levanta a los que les llegó la hora en los chunks cargados y olvida a los que arden (lo llama el `EventManager` cada vez que avanza el reloj). Con
 * alguien encima, espera a que se vaya; mientras lo carnean, también.
 */
export function levantarCaidos(ahora = Tiempo.obtenerTranscurrido()): void {
	RegistroDeCaidos.todos().forEach((tile) => {
		if (tile.quema()) {
			quemarCaidos(tile);
			return;
		}
		const listo = caidosEn(tile).find((cadaver) => cadaver.seLevantaEn <= ahora && !loCarnean(tile, cadaver));
		if (listo && !tile.actor) levantar(tile, listo);
		// Se levantó, lo carnearon o se lo llevaron.
		if (!caidosEn(tile).length) RegistroDeCaidos.quitar(tile);
	});
}

/** Los del chunk que se acaba de cargar. */
alCargarUnChunk((chunk: Chunk) => chunk.obtenerTiles().forEach((tile) => {
	if (caidosEn(tile).length) RegistroDeCaidos.agregar(tile);
}));
