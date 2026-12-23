import type { DatosPeligroDeFeature } from '../datos/esquemas/componentes';
import type Tile from '../mapa/Tile';
import type Entidad from './Entidad';
import { Stats } from './stats/stats';

/**
 * Las trampas en las que se cae (spec `specs/archivo/56-refugio-y-base.md`, TRP-3 y TRP-4): una feature con `peligro` (el pozo con estacas). Acá, qué
 * trampa hay y quién la ve; caer en una está en `acciones/CaerEnTrampa.ts`. Los lazos, que atrapan solos, en `mapa/trampas.ts`.
 */

/** Con esta `INT` o más, un NPC ve las trampas y las evita (TRP-4). Los animales y los no muertos no llegan. */
export const INT_PARA_VER_TRAMPAS = 5;

/** Lo que le hace la feature del tile a quien entra, si es una trampa; si no, `undefined`. */
export function trampaDe(tile: Tile): DatosPeligroDeFeature | undefined {
	return tile.feature?.peligro as DatosPeligroDeFeature | undefined;
}

/** Si el actor vuela (CRR-5 de `specs/archivo/61-criaturas.md`; ver `transitabilidad.ts`): no cae en nada. */
export function vuela(actor: Entidad): boolean {
	return !!actor.movimientoComp?.vuela;
}

/** Si el actor evita la trampa del tile (TRP-4): hay una y la ve. El jugador las ve siempre: elige si entra. Quien vuela no la evita: le pasa por encima. */
export function evitaLaTrampa(actor: Entidad, tile: Tile): boolean {
	return !!trampaDe(tile) && !vuela(actor) && (actor.flags.has('JUGADOR') || Stats.valor(actor, 'INT') >= INT_PARA_VER_TRAMPAS);
}
