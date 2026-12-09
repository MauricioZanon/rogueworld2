import { accionPorDefecto, accionesPosibles } from '../../../entidades/acciones/accionesPosibles';
import { ataqueParaApuntar, chanceADistancia } from '../../../entidades/distancia';
import Entidad from '../../../entidades/Entidad';
import { PosicionLocal } from '../../../mapa/Posicion';
import Tile from '../../../mapa/Tile';
import { PuntoEnElMapa, Tooltip, useStore } from '../../../store/store';
import { trayectoria } from '../../../utils/FOV/FOV';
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
	const descripcion = describirTile(tile, jugador.visionComp, jugador);
	const disparo = disparoDelClic(tile, jugador);
	if (!disparo) return { punto: { ...punto }, descripcion };
	return { punto: { ...punto }, descripcion: [...descripcion, disparo.linea], trayectoria: disparo.trayectoria };
}

/**
 * Si un clic en el tile dispararía (punto 4 de `specs/archivo/ataques-a-distancia.md`): la línea que lo anticipa, con la
 * chance, y la trayectoria que dibuja el mapa. Si no, `null`.
 */
function disparoDelClic(tile: Tile, jugador: Entidad): { linea: string; trayectoria: PosicionLocal[] } | null {
	if (!jugador.posicion || tile.posicion.cz !== jugador.posicion.cz) return null;
	if (accionPorDefecto(accionesPosibles(jugador, tile))?.id !== 'disparar') return null;
	const ataque = ataqueParaApuntar(jugador);
	if (!ataque) return null;
	const chance = Math.round(chanceADistancia(jugador, tile, ataque) * 100);
	return {
		linea: `Left click: shoot (${ chance }% to hit).`,
		trayectoria: (trayectoria(jugador.posicion, tile.posicion) ?? []).map((paso) => ({ ...paso.posicion })),
	};
}

function iguales(a: Tooltip | null, b: Tooltip | null): boolean {
	if (!a || !b) return a === b;
	return a.punto.x === b.punto.x && a.punto.y === b.punto.y
		&& a.punto.ancho === b.punto.ancho && a.punto.alto === b.punto.alto
		&& a.descripcion.join('\n') === b.descripcion.join('\n')
		&& clave(a.trayectoria) === clave(b.trayectoria);
}

function clave(pasos: PosicionLocal[] | undefined): string {
	return (pasos ?? []).map((p) => `${ p.cx },${ p.cy },${ p.tx },${ p.ty }`).join(';');
}
