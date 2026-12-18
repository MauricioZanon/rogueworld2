import { PosicionGlobal, obtenerLocal } from '../../mapa/Posicion';
import Tile from '../../mapa/Tile';
import type Entidad from '../Entidad';
import { turnosParaRomper } from '../romper';
import { FormaDeAtravesar, comoAtravesar } from './puertas';

/**
 * Cuánto le cuesta al actor pasar por las puertas que no se atraviesan sin más, para el A* (spec
 * `specs/archivo/20-cerraduras-y-barreras.md`, IAB-2): los turnos extra de cada forma (abrir, 1; abrir con la llave o destrabar y después
 * abrir, 2; romper, lo que tarda en promedio). Así un zombi prefiere una vuelta corta a romper una puerta.
 */

/** Las formas que acepta quien pide el camino: el jugador nunca rompe por el camino del clic. */
export type OpcionesDeAtravesar = { rompe?: boolean };

const TURNOS_EXTRA: Record<Exclude<FormaDeAtravesar, 'romper'>, number> = { abrir: 1, abrirConLlave: 2, destrabar: 2 };

/** La función `atravesar` del A* para el actor: el costo extra de cada tile intransitable que puede pasar, o `null`. */
export function atravesarPara(actor: Entidad, { rompe = true }: OpcionesDeAtravesar = {}): (tile: Tile, desde: PosicionGlobal) => number | null {
	return (tile, desde) => {
		const forma = comoAtravesar(actor, tile, obtenerLocal(desde));
		if (!forma || (forma === 'romper' && !rompe)) return null;
		return forma === 'romper' ? turnosParaRomper(actor, tile.terreno.romper) : TURNOS_EXTRA[forma];
	};
}
