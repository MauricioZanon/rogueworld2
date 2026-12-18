import { VisionComp } from '../../../entidades/componentes/VisionComp';
import Tile from '../../../mapa/Tile';

/**
 * Cómo se dibuja un tile de la pantalla:
 * - `visible`: como es ahora, con sus actores y la luz;
 * - `recordado`: en gris, con el símbolo que tenía la última vez que se vio y sin actores;
 * - `desconocido`: nunca se vio, no se dibuja.
 *
 * Dormido (`durmiendo`, DOR-5 de `specs/archivo/15-necesidades.md`), no se ve nada: lo visible se dibuja como recordado. Con
 * `verTodo` (el interruptor del menú de debug, DBGM-4 de `specs/archivo/menu-de-debug.md`), todo es visible.
 */
export type Vista =
	| { tipo: 'visible' }
	| { tipo: 'recordado'; simbolo: string }
	| { tipo: 'desconocido' };

export function queSeVe(tile: Tile, vision: VisionComp, durmiendo = false, verTodo = false): Vista {
	if (verTodo || (!durmiendo && vision.tilesVisibles?.has(tile))) {
		return { tipo: 'visible' };
	}
	const simbolo = vision.memoria?.get(tile);
	return simbolo ? { tipo: 'recordado', simbolo } : { tipo: 'desconocido' };
}
