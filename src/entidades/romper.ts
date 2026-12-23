import { DatosRomper } from '../datos/esquemas/componentes';
import { distanciaEntre } from '../mapa/Posicion';
import Tile from '../mapa/Tile';
import { IdEntidad } from '../types/types';
import { Eventos } from '../utils/eventos/Eventos';
import { refrescarVisionDelJugador } from '../utils/FOV/FOV';
import type Entidad from './Entidad';
import EntidadFactory from './EntidadFactory';
import { herramientaPara, lentitudDe, nivelDeCualidad } from './herramientas';
import { hacerRuido } from './ruido';
import { Stats } from './stats/stats';

/**
 * Romper un terreno a golpes (spec `specs/archivo/20-cerraduras-y-barreras.md`, punto 4): las puertas y la pared de madera. El jugador
 * lo hace con la actividad `romper` (`actividades/romper.ts`); los NPC que rompen puertas, de a un golpe por turno con
 * `Acciones.golpearPuerta`. Acá están las reglas y lo que pasa al romperse. Sin dependencias de `Acciones`.
 */

/** La fuerza con la que `romper.tiempo` es el tiempo de los datos. */
export const FUERZA_DE_REFERENCIA = 10;
/** Cuánto suma a la fuerza cada nivel de la mejor herramienta para talar que lleva. */
export const FUERZA_POR_NIVEL_DE_TALAR = 10;
/** Hasta dónde se oye que se rompe algo. */
export const RADIO_DEL_RUIDO_DE_ROMPER = 15;
const MS_POR_SEGUNDO = 1000;

/**
 * Cuánto tarda el actor en romperlo, en ms (ROM-1): el `tiempo` de los datos con `STR` 10 y sin herramienta, menos con
 * más fuerza o con algo para talar: `tiempo × 10 / (STR + 10 × nivel de TALAR)`, más si está gastado, pero nunca más que sin nada.
 */
export function duracionDeRomper(actor: Entidad, romper: DatosRomper): number {
	const str = Stats.valor(actor, 'STR');
	const sinNada = romper.tiempo * MS_POR_SEGUNDO * FUERZA_DE_REFERENCIA / Math.max(1, str);
	const fuerza = str + (FUERZA_POR_NIVEL_DE_TALAR * nivelDeCualidad(actor, 'TALAR'));
	const conHerramienta = romper.tiempo * MS_POR_SEGUNDO * FUERZA_DE_REFERENCIA / Math.max(1, fuerza) * lentitudDe(herramientaPara(actor, 'TALAR', 1));
	return Math.round(Math.min(sinNada, conHerramienta));
}

/** Cuántos turnos tarda en promedio (cada acción cuesta ≈ 1 s): el costo de romperlo para el A*. */
export function turnosParaRomper(actor: Entidad, romper: DatosRomper): number {
	return Math.max(1, Math.round(duracionDeRomper(actor, romper) / MS_POR_SEGUNDO));
}

/**
 * Por qué el actor no puede romper el terreno del tile (ROM-2), o `undefined` si puede: tiene que estar al lado, el
 * terreno tiene que romperse y no puede haber nadie ni nada encima.
 */
export function motivoParaNoRomper(actor: Entidad, tile: Tile): string | undefined {
	if (!tile.terreno?.romper) return 'That can\'t be broken.';
	if (!actor.posicion || distanciaEntre(actor.posicion, tile.posicion) !== 1) return 'It\'s too far away.';
	if (tile.actor) return `The ${ tile.actor.nombreComp?.nombre ?? tile.actor.id } is in the way.`;
	if (tile.items.length) return 'There are things in the way.';
	return undefined;
}

/**
 * Lo rompe (ROM-2): el terreno queda en `romper.queda`, se recalcula el FOV del jugador si lo ve (una puerta rota deja
 * ver), se oye (`hacerRuido`) y emite `romper` con `rompio`. No mira los motivos: eso lo hacen la actividad y la acción.
 */
export function completarRomper(actor: Entidad, tile: Tile): void {
	const { romper, id: terreno } = tile.terreno;
	tile.terreno = EntidadFactory.obtenerDefinicion(romper.queda as IdEntidad);
	refrescarVisionDelJugador(tile, actor.flags.has('JUGADOR') ? actor : undefined);
	Eventos.emitir('romper', { actor, tile, terreno, rompio: true });
	hacerRuido(tile, RADIO_DEL_RUIDO_DE_ROMPER, actor);
}
