import { accionPorDefecto, accionesPosibles, avisoDeAtacar } from '../../../entidades/acciones/accionesPosibles';
import { motivoParaNoAtacar } from '../../../entidades/acciones/motivoParaNoAtacar';
import { ataqueParaApuntar, chanceADistancia } from '../../../entidades/distancia';
import Entidad from '../../../entidades/Entidad';
import { estaDesprevenido } from '../../../entidades/sigilo';
import { PosicionLocal } from '../../../mapa/Posicion';
import Tile from '../../../mapa/Tile';
import { PuntoEnElMapa, Tooltip, useStore } from '../../../store/store';
import { EventManager } from '../../../utils/event-manager/eventManager';
import { trayectoria } from '../../../utils/FOV/FOV';
import { describirTile } from './describirTile';
import { queSeVe } from './queSeVe';

/** El tile bajo el mouse y dónde está el puntero, o `null` si el puntero no está sobre el mapa. */
export type Señalado = { tile: Tile; punto: PuntoEnElMapa } | null;

/** El turno del jugador en que se movió el mouse por última vez, o `null` si no se movió desde que empezó la pantalla. */
let turnoDelPuntero: number | null = null;

/**
 * El mouse se movió sobre el mapa (TOOL-1 de `specs/archivo/mejoras-de-interfaz.md`): lo llama `GameScreenVC` en `pointermove`.
 * El tooltip se ve solo hasta que empieza otro turno del jugador.
 */
export function registrarMovimientoDelPuntero(): void {
	turnoDelPuntero = EventManager.turnoDelJugador();
}

/** Si el mouse se movió en el turno del jugador en curso (TOOL-1). */
export function elPunteroSeMovioEsteTurno(): boolean {
	return turnoDelPuntero === EventManager.turnoDelJugador();
}

/** Olvida el último movimiento del mouse: lo llama `GameScreenVC` al desmontarse. */
export function olvidarMovimientoDelPuntero(): void {
	turnoDelPuntero = null;
}

/**
 * Copia al store el tooltip del tile bajo el mouse (MOUSE-3): lo que el jugador sabe de él (`describirTile`), o
 * `null` si el puntero no está sobre el mapa o el tile nunca se vio. Lo llama el game loop en cada frame, con el tile
 * que está ahora bajo el puntero: así se actualiza si el tile cambia (o si el jugador se mueve) sin mover el mouse.
 * Si el mouse no se movió en este turno del jugador, no hay tooltip (TOOL-1): no se queda pegado mientras el mapa se mueve
 * debajo. Solo actualiza el store si cambió algo.
 */
export function sincronizarTooltip(señalado: Señalado): void {
	const { player, tooltip, setTooltip } = useStore.getState();
	const nuevo = elPunteroSeMovioEsteTurno() ? calcularTooltip(señalado, player?.visionComp ? player : null) : null;
	if (!iguales(tooltip, nuevo)) {
		setTooltip(nuevo);
	}
}

function calcularTooltip(señalado: Señalado, jugador: Entidad | null): Tooltip | null {
	if (!señalado || !jugador) return null;
	const { tile, punto } = señalado;
	const { tipo } = queSeVe(tile, jugador.visionComp);
	if (tipo === 'desconocido') return null;
	const descripcion = describirTile(tile, jugador.visionComp, jugador);
	if (tipo === 'visible' && sePuedeTraicionar(tile.actorVisible, jugador)) descripcion.push(GOLPE_A_TRAICION);
	const disparo = disparoDelClic(tile, jugador);
	if (!disparo) return { punto: { ...punto }, descripcion };
	return { punto: { ...punto }, descripcion: [...descripcion, disparo.linea], trayectoria: disparo.trayectoria };
}

/** Lo que el tooltip de un desprevenido explica (SIGI-4 de `specs/archivo/39-sigilo.md`). */
const GOLPE_A_TRAICION = 'Unaware of you: a sneak attack ignores their dodging and, in melee, hits twice as hard.';

/** Si el actor está desprevenido y atacarlo no es una ofensa (a un aldeano dormido no se lo propone). */
function sePuedeTraicionar(actor: Entidad | null | undefined, jugador: Entidad): boolean {
	return !!actor && actor !== jugador && estaDesprevenido(actor, jugador) && !motivoParaNoAtacar(jugador, actor) && !avisoDeAtacar(jugador, actor);
}

/**
 * Si un clic en el tile dispararía (punto 4 de `specs/archivo/13-ataques-a-distancia.md`): la línea que lo anticipa, con la
 * chance, y la trayectoria que dibuja el mapa. Si no, `null`.
 */
function disparoDelClic(tile: Tile, jugador: Entidad): { linea: string; trayectoria: PosicionLocal[] } | null {
	if (!jugador.posicion || tile.posicion.cz !== jugador.posicion.cz) return null;
	if (accionPorDefecto(accionesPosibles(jugador, tile))?.id !== 'disparar') return null;
	const ataque = ataqueParaApuntar(jugador, undefined, tile.actorVisible);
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
