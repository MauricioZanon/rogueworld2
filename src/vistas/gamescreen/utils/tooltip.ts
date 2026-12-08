import Entidad from '../../../entidades/Entidad';
import Tile from '../../../mapa/Tile';
import { PuntoEnElMapa, Tooltip, useStore } from '../../../store/store';
import { describirTile } from './describirTile';
import { queSeVe } from './queSeVe';

/** El tile bajo el mouse y dónde está el puntero, o `null` si el puntero no está sobre el mapa. */
export type Señalado = { tile: Tile; punto: PuntoEnElMapa } | null;

/**
 * Copia al store el tooltip del tile bajo el mouse (MOUSE-3): lo que el jugador sabe de él (`describirTile`), o
 * `null` si el puntero no está sobre el mapa o el tile nunca se vio. Lo llama el game loop en cada frame, con el tile
 * que está ahora bajo el puntero: así se actualiza si el tile cambia (o si el jugador se mueve) sin mover el mouse.
 * Solo actualiza el store si cambió algo.
 */
export function sincronizarTooltip(señalado: Señalado): void {
	const { player, tooltip, setTooltip } = useStore.getState();
	const nuevo = calcularTooltip(señalado, player?.visionComp ? player : null);
	if (!iguales(tooltip, nuevo)) {
		setTooltip(nuevo);
	}
}

function calcularTooltip(señalado: Señalado, jugador: Entidad | null): Tooltip | null {
	if (!señalado || !jugador) return null;
	const { tile, punto } = señalado;
	if (queSeVe(tile, jugador.visionComp).tipo === 'desconocido') return null;
	return { punto: { ...punto }, descripcion: describirTile(tile, jugador.visionComp, jugador) };
}

function iguales(a: Tooltip | null, b: Tooltip | null): boolean {
	if (!a || !b) return a === b;
	return a.punto.x === b.punto.x && a.punto.y === b.punto.y
		&& a.punto.ancho === b.punto.ancho && a.punto.alto === b.punto.alto
		&& a.descripcion.join('\n') === b.descripcion.join('\n');
}
