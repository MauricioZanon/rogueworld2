import { distanciaEntre } from '../../mapa/Posicion';
import type Tile from '../../mapa/Tile';
import type Entidad from '../Entidad';
import { Stats } from '../stats/stats';
import { DatosHechizo } from '../../datos/esquemas/hechizos';
import { hechizosQuePuedeAprender, motivoParaNoAprenderNinguno } from './conocimiento';

/**
 * Los santuarios (spec `specs/archivo/35-aprender-hechizos.md`, punto 4): una feature con `santuario` enseña sus hechizos a quien medita junto a
 * ella (la actividad `meditar`). No pide leer ni luz, y no se gasta. Sin dependencias de `Acciones`.
 */

/** Lo que lleva meditar en un santuario con `aprendizaje` 100 (SAN-3): una hora de juego. */
export const TIEMPO_EN_EL_SANTUARIO = 60 * 60 * 1000;
export const NO_HAY_SANTUARIO = 'There\'s no shrine there.';
export const LEJOS_DEL_SANTUARIO = 'You need to be next to the shrine.';
export const NADA_MAS_QUE_ENSEÑAR = 'The shrine has nothing more to teach you.';

/** La feature del tile, si es un santuario. */
export function santuarioDe(tile: Tile): Entidad | undefined {
	return tile.feature?.santuario ? tile.feature : undefined;
}

/** `shrine of flame`. */
export function nombreDelSantuario(santuario: Entidad): string {
	return santuario.nombreComp?.nombre ?? santuario.id;
}

/** Los hechizos del santuario del tile que el actor puede aprender ahora. */
export function hechizosDelSantuario(actor: Entidad, tile: Tile): DatosHechizo[] {
	const santuario = santuarioDe(tile);
	return santuario ? hechizosQuePuedeAprender(actor, santuario.santuario.hechizos) : [];
}

/**
 * Por qué el actor no puede meditar en el santuario del tile (SAN-2), o `undefined`: que no haya santuario, que esté lejos (ni en
 * su tile ni al lado) o que no tenga nada que aprender de él (le falta el nivel para lo que no sabe, o ya lo sabe todo).
 */
export function motivoParaMeditar(actor: Entidad, tile: Tile): string | undefined {
	const santuario = santuarioDe(tile);
	if (!santuario) return NO_HAY_SANTUARIO;
	if (!actor.posicion || distanciaEntre(actor.posicion, tile.posicion) > 1) return LEJOS_DEL_SANTUARIO;
	return motivoParaNoAprenderNinguno(actor, santuario.santuario.hechizos, NADA_MAS_QUE_ENSEÑAR);
}

/** Cuánto tarda el actor en meditar, en ms (SAN-3): una hora dividida por el `aprendizaje`. */
export function duracionDeMeditar(actor: Entidad): number {
	return Math.round(TIEMPO_EN_EL_SANTUARIO * 100 / Stats.valor(actor, 'aprendizaje'));
}
