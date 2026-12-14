import Actor from '../../../entidades/Actor';
import { crearActor } from '../../../entidades/debug/actores';
import { teletransportar } from '../../../entidades/debug/mundo';
import { Direccion } from '../../../mapa/Direcciones';
import Mapa from '../../../mapa/Mapa';
import { PosicionLocal, aplicarDireccion } from '../../../mapa/Posicion';
import Tile from '../../../mapa/Tile';
import { CursorDebug, PropositoDelCursorDebug, useStore } from '../../../store/store';
import { esDesarrollo } from '../../../utils/desarrollo';
import { MensajeConsola } from '../utils/MensajeConsola';

/**
 * El controlador del menú de debug (spec `specs/archivo/menu-de-debug.md`): abre la ventana, deja en la consola lo que hizo cada
 * herramienta y maneja el cursor para elegir un tile del mapa. La lógica está en `entidades/debug/`.
 */

/** Abre el menú de debug (DBG-2), solo en desarrollo; también con la partida terminada. */
export function abrirDebug(): void {
	if (!esDesarrollo()) return;
	useStore.getState().setVentana({ tipo: 'debug' });
}

/** Vuelve a la lista principal del menú. */
export function volverAlDebug(): void {
	useStore.getState().setVentana({ tipo: 'debug' });
}

export function cerrarDebug(): void {
	useStore.getState().setVentana(null);
}

/** Abre el inspector del actor que está en esa posición (DBGA-2). */
export function inspeccionar(posicion: PosicionLocal): void {
	useStore.getState().setVentana({ tipo: 'debug', actor: { ...posicion } });
}

/** El actor del inspector abierto, o `null` si ya no está en esa posición (murió, se movió o se quitó). */
export function actorInspeccionado(posicion: PosicionLocal): Actor | null {
	const actor = Mapa.obtenerTile(posicion).actor;
	return actor instanceof Actor ? actor : null;
}

/** Deja en la consola lo que hizo el debug (DBG-6). */
export function avisarDebug(texto: string): void {
	useStore.getState().agregarMensajeALaConsola(MensajeConsola.debug(texto));
}

/** El jugador de la partida en curso. */
export function jugadorDelDebug(): Actor {
	return useStore.getState().player as Actor;
}

const TITULOS: Record<PropositoDelCursorDebug['tipo'], string> = {
	teletransportar: 'Teleport: choose a place',
	crearActor: 'Spawn: choose a place',
	elegirActor: 'Choose someone',
};

const NADIE = 'There is no one there.';

/** Lo que hay en el tile, sin importar si el jugador lo ve: el debug lo sabe todo. */
function describirParaElDebug(tile: Tile): string[] {
	const lineas: string[] = [];
	if (tile.actor) lineas.push(tile.actor.nombreComp.nombre);
	if (tile.items.length > 0) lineas.push(`${ tile.items.length } item${ tile.items.length === 1 ? '' : 's' }`);
	if (tile.feature) lineas.push(tile.feature.nombreComp.nombre);
	if (tile.terreno) lineas.push(tile.terreno.nombreComp.nombre);
	const { cx, cy, cz, tx, ty } = tile.posicion;
	lineas.push(`${ cx }, ${ cy }, ${ cz } · ${ tx }, ${ ty }`);
	return lineas;
}

function armarCursor(posicion: PosicionLocal, proposito: PropositoDelCursorDebug): CursorDebug {
	const tile = Mapa.obtenerTile(posicion);
	const motivo = proposito.tipo === 'elegirActor' && (!tile.actor || tile.actor === jugadorDelDebug()) ? NADIE : undefined;
	return {
		posicion: { ...tile.posicion },
		proposito,
		titulo: TITULOS[proposito.tipo],
		descripcion: describirParaElDebug(tile),
		...(motivo ? { motivo } : {}),
	};
}

/**
 * Empieza a elegir un tile con el cursor del debug (DBGM-1): la ventana se cierra para ver el mapa, el juego sigue en pausa
 * (`avanzarElJuego`) y el cursor empieza en el jugador.
 */
export function empezarCursorDebug(proposito: PropositoDelCursorDebug): void {
	const estado = useStore.getState();
	estado.setVentana(null);
	estado.setCursorDebug(armarCursor(jugadorDelDebug().posicion, proposito));
}

/** Pone el cursor en esa posición (el mouse). */
export function ponerCursorDebug(posicion: PosicionLocal): void {
	const { cursorDebug, setCursorDebug } = useStore.getState();
	if (cursorDebug) setCursorDebug(armarCursor(posicion, cursorDebug.proposito));
}

/** Mueve el cursor un tile en esa dirección (las teclas de movimiento). */
export function moverCursorDebug(direccion: Direccion): void {
	const { cursorDebug } = useStore.getState();
	if (cursorDebug) ponerCursorDebug(aplicarDireccion(cursorDebug.posicion, direccion));
}

/** Sale del cursor y vuelve al menú de debug. */
export function cancelarCursorDebug(): void {
	useStore.getState().setCursorDebug(null);
	volverAlDebug();
}

/**
 * Elige el tile del cursor y hace lo que lo pidió: teletransportar al jugador, crear el actor o abrir el inspector del actor
 * que está ahí. Con un motivo (no hay nadie que elegir), lo dice la consola y sigue eligiendo.
 */
export function confirmarCursorDebug(): void {
	const { cursorDebug, setCursorDebug } = useStore.getState();
	if (!cursorDebug) return;
	if (cursorDebug.motivo) {
		avisarDebug(cursorDebug.motivo);
		return;
	}
	const { posicion, proposito } = cursorDebug;
	setCursorDebug(null);
	switch (proposito.tipo) {
		case 'teletransportar':
			avisarDebug(teletransportar(jugadorDelDebug(), posicion) ? 'Teleported.' : 'There\'s nowhere to stand near there.');
			return;
		case 'crearActor': {
			const actor = crearActor(proposito.idActor, posicion);
			avisarDebug(actor ? `Spawned ${ actor.nombreComp.nombre }.` : 'There\'s nowhere to put it near there.');
			return;
		}
		case 'elegirActor':
			inspeccionar(posicion);
	}
}
