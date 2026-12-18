import { VisionComp } from '../../../entidades/componentes/VisionComp';
import Tile from '../../../mapa/Tile';

/**
 * Con qué opacidad se dibuja lo recordado (en gris): fija, sea de día o de noche. Menos que un tile que se ve a la
 * luz, un poco más que uno que se ve a oscuras de cerca (LUZI-1 de `specs/archivo/16-luz-y-fuego.md`).
 */
export const ALFA_RECORDADO = 0.7;

/** El brillo con que se dibuja un tile visible: el que calculó el FOV (`visionComp.brillo`) o, si no lo tiene, 1. */
export function brilloDe(tile: Tile, vision: VisionComp): number {
	return vision.brillo?.get(tile) ?? 1;
}

/** La opacidad como los dos dígitos hexadecimales que se agregan a un color `#rrggbb`. */
export function alfaHexa(alfa: number): string {
	// Dos dígitos siempre: con uno solo el color quedaría inválido (#rrggbb + a).
	return Math.round(Math.min(1, Math.max(0, alfa)) * 255).toString(16).padStart(2, '0');
}
