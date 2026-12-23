import { distanciaEntre } from '../../mapa/Posicion';
import Tile from '../../mapa/Tile';
import { Eventos } from '../../utils/eventos/Eventos';
import RNG from '../../utils/RNG/RNG';
import type Entidad from '../Entidad';
import { completarRomper, duracionDeRomper } from '../romper';

/** Cada golpe dura ≈ 1 segundo: la chance de romperla es la parte del tiempo total que representa. */
const MS_POR_GOLPE = 1000;

/**
 * Un golpe de un NPC contra el terreno del tile (spec `specs/archivo/20-cerraduras-y-barreras.md`, ROM-3): lo rompe con una chance
 * (`RNG`) que da en promedio el mismo tiempo que la actividad del jugador (`duracionDeRomper`), sin guardar cuánto lleva.
 * Si lo rompe, `completarRomper`; si no, emite `romper` con `rompio: false`. Cuesta un turno; devuelve `false` (no lo
 * consume) si el terreno no se rompe, aguanta los golpes (un muro de madera, MUR-3 de `specs/archivo/56-refugio-y-base.md`) o no está al lado.
 */
export default (actor: Entidad, tile: Tile): boolean => {
	const romper = tile.terreno?.romper;
	if (!romper || romper.aguantaGolpes || !actor.posicion || distanciaEntre(actor.posicion, tile.posicion) !== 1 || tile.actor) return false;
	if (RNG.getRandom() < chanceDeRomperDeUnGolpe(actor, tile)) {
		completarRomper(actor, tile);
	} else {
		Eventos.emitir('romper', { actor, tile, terreno: tile.terreno.id, rompio: false });
	}
	return true;
};

/** La chance de que un golpe lo rompa, de 0 a 1. */
export function chanceDeRomperDeUnGolpe(actor: Entidad, tile: Tile): number {
	return Math.min(1, MS_POR_GOLPE / duracionDeRomper(actor, tile.terreno.romper));
}
