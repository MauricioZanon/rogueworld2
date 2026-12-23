import type { PosicionLocal } from '../Posicion';

/**
 * Las del inicio: siempre en el mismo lugar (las de antes de las locaciones procedurales y la aldea al este, ALD-1 de
 * `specs/archivo/32-aldeas-npc-y-comercio.md`), con nivel 1. Sin dependencias: también las usa la validación de los datos.
 */
export const LOCACIONES_DEL_INICIO: readonly { tipo: string, centro: PosicionLocal }[] = [
	{ tipo: 'cave', centro: { cx: 0, cy: -4, cz: 0, tx: 0, ty: 0 } },
	{ tipo: 'old_dungeon', centro: { cx: 0, cy: 4, cz: 0, tx: 12, ty: 12 } },
	{ tipo: 'graveyard', centro: { cx: -4, cy: 0, cz: 0, tx: 12, ty: 12 } },
	{ tipo: 'village', centro: { cx: 4, cy: 0, cz: 0, tx: 12, ty: 12 } },
];
