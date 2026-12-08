import { PuntoEnElMapa } from '../../store/store';

export type EstiloJuntoAlCursor = { left?: number; right?: number; top?: number; bottom?: number };

/**
 * La posición (`position: absolute`, dentro del mapa) de algo que se muestra junto al cursor, a `separacion` píxeles,
 * hacia el lado donde hay más lugar: a la derecha y abajo del cursor en la mitad superior izquierda del mapa, a la
 * izquierda en la mitad derecha y arriba en la mitad inferior. Así no queda cortado por el borde.
 */
export function estiloJuntoAlCursor({ x, y, ancho, alto }: PuntoEnElMapa, separacion: number): EstiloJuntoAlCursor {
	const estilo: EstiloJuntoAlCursor = {};
	if (x <= ancho / 2) {
		estilo.left = x + separacion;
	} else {
		estilo.right = ancho - x + separacion;
	}
	if (y <= alto / 2) {
		estilo.top = y + separacion;
	} else {
		estilo.bottom = alto - y + separacion;
	}
	return estilo;
}
