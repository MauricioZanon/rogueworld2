import Acciones from '../../../entidades/acciones/Acciones';
import {
	ACCIONES_SIN_TURNO, IdAccion, accionPorDefecto, accionesPosibles, buscarAccion, ejecutarAccion
} from '../../../entidades/acciones/accionesPosibles';
import { Actividades } from '../../../entidades/actividades/Actividades';
import { motivoParaNoCerrar } from '../../../entidades/acciones/Cerrar';
import Entidad from '../../../entidades/Entidad';
import { Direccion } from '../../../mapa/Direcciones';
import Mapa from '../../../mapa/Mapa';
import { PosicionLocal } from '../../../mapa/Posicion';
import Tile from '../../../mapa/Tile';
import { useStore } from '../../../store/store';
import { EventManager } from '../../../utils/event-manager/eventManager';
import { describirParaElJugador } from '../utils/describirTile';
import { MensajeConsola } from '../utils/MensajeConsola';
import { recordarObjetivo } from './apuntar';
import { queSeVe } from '../utils/queSeVe';

/**
 * Lo que pide el jugador, sea con una tecla, un botón o un menú. Las acciones pasan por
 * `EventManager.accionDelJugador`, que las ignora si no es su turno; si una no se puede, la consola dice por qué.
 */

/** El motivo de todo lo que no se puede hacer con la partida terminada (el menú contextual, los botones). */
export const PARTIDA_TERMINADA = 'The game is over.';

/**
 * Hace la acción del jugador sobre el tile (ver `accionesPosibles`) o, si no se puede, dice por qué en la consola,
 * sin consumir el turno. Fuera del turno del jugador no hace nada. Caminar y descansar no consumen el turno: asignan el
 * camino o empiezan la actividad, que el jugador sigue en sus próximos turnos.
 */
export function intentar(tile: Tile, id: IdAccion): void {
	if (!EventManager.esTurnoDelJugador()) return;
	const { motivo } = buscarAccion(useStore.getState().player, tile, id);
	if (motivo) {
		avisar(motivo);
		return;
	}
	// El clic o el menú también eligen el objetivo del modo apuntar (APU-3).
	if (id === 'disparar' && tile.actor) recordarObjetivo(tile.actor);
	EventManager.accionDelJugador((jugador) => ejecutarAccion(jugador, tile, id) && !ACCIONES_SIN_TURNO.includes(id));
}

/**
 * Empieza a descansar (ACTI-4): un rato (`duracion`, en milisegundos de juego) o, sin duración, hasta curarse. No
 * consume el turno: los pasos los da el `EventManager`. Si no se puede, dice por qué en la consola.
 */
export function descansar(duracion?: number): void {
	if (!EventManager.esTurnoDelJugador()) return;
	const opciones = duracion === undefined ? {} : { duracion };
	const motivo = Actividades.motivoParaEmpezar(useStore.getState().player, 'descansar', opciones);
	if (motivo) {
		avisar(motivo);
		return;
	}
	EventManager.accionDelJugador((jugador) => {
		Actividades.empezar(jugador, 'descansar', opciones);
		return false;
	});
}

/** Detiene la actividad en curso del jugador (Escape, el botón del panel): queda pausada. No consume el turno. */
export function detenerActividad(): void {
	Actividades.detener(useStore.getState().player);
}

/** Retoma la actividad pausada del jugador o, si no se puede, dice por qué en la consola. */
export function retomarActividad(): void {
	if (!EventManager.esTurnoDelJugador()) return;
	const motivo = Actividades.motivoParaRetomar(useStore.getState().player);
	if (motivo) {
		avisar(motivo);
		return;
	}
	EventManager.accionDelJugador((jugador) => {
		Actividades.retomar(jugador);
		return false;
	});
}

/** Olvida la actividad pausada del jugador (el botón Descartar del panel). */
export function descartarActividad(): void {
	Actividades.descartar(useStore.getState().player);
}

/**
 * El clic izquierdo en un tile (MOUSE-1): hace su acción por defecto (`accionPorDefecto`). Si no hay ninguna, dice en
 * la consola por qué no se puede la primera, salvo en un tile que el jugador nunca vio (ahí no hay nada que explicar).
 * Fuera del turno del jugador no hace nada.
 */
export function hacerAccionPorDefecto(tile: Tile): void {
	if (!EventManager.esTurnoDelJugador()) return;
	const { player } = useStore.getState();
	if (queSeVe(tile, player.visionComp ?? { rango: 0 }).tipo === 'desconocido') return;
	const acciones = accionesPosibles(player, tile);
	const accion = accionPorDefecto(acciones);
	if (accion) {
		intentar(tile, accion.id);
		return;
	}
	const bloqueada = acciones.find((posible) => posible.motivo);
	if (bloqueada) avisar(bloqueada.motivo);
}

/** `intentar` sobre el tile del jugador (recoger, subir, bajar, esperar). */
export function intentarAqui(id: IdAccion): void {
	intentar(tileDelJugador(), id);
}

/**
 * Un paso hacia esa dirección (`bump`: ataca, abre o avanza). Si no se pudo porque hay alguien que no es un
 * enemigo, dice por qué. Contra una pared no dice nada: pasa a cada rato y llenaría la consola.
 */
export function moverse(direccion: Direccion): void {
	if (!EventManager.esTurnoDelJugador()) return;
	if (EventManager.accionDelJugador((jugador) => Acciones.bump(jugador, direccion))) return;
	const { player } = useStore.getState();
	const destino = Mapa.obtenerTile(player.posicion, direccion);
	if (destino.actor) {
		const { motivo } = buscarAccion(player, destino, 'atacar');
		if (motivo) avisar(motivo);
	}
}

/**
 * Cierra la única puerta abierta adyacente al jugador que se puede cerrar. Si hay varias, pide la dirección (con
 * `accionPendiente`, ver `PlayerViewController`); si no hay ninguna, lo avisa en la consola, con el motivo si hay una
 * que no se puede cerrar (por ejemplo, con items).
 */
export function cerrarPuerta(): void {
	if (!EventManager.esTurnoDelJugador()) return;
	const { player, setAccionPendiente } = useStore.getState();
	const { puertas, motivo } = puertasParaCerrar(player);
	if (puertas.length === 0) {
		avisar(motivo);
	} else if (puertas.length === 1) {
		EventManager.accionDelJugador((jugador) => Acciones.cerrar(jugador, puertas[0]));
	} else {
		setAccionPendiente({ accion: 'cerrar', pregunta: 'Close which door?' });
	}
}

/**
 * Las puertas abiertas adyacentes al jugador que puede cerrar y, si no hay ninguna, por qué: el motivo de la primera
 * que no se puede cerrar (por ejemplo, con items) o que no hay ninguna. Lo usan la tecla y el botón de cerrar.
 */
export function puertasParaCerrar(jugador: Entidad): { puertas: Tile[]; motivo?: string } {
	const abiertas = Mapa.obtenerTilesAdyacentes(jugador.posicion).filter((tile) => tile.terreno?.cerrar);
	const puertas = abiertas.filter((tile) => !motivoParaNoCerrar(jugador, tile));
	if (puertas.length) return { puertas };
	return { puertas, motivo: abiertas.length ? motivoParaNoCerrar(jugador, abiertas[0]) : 'There\'s no open door next to you.' };
}

/** Pone el cursor del modo mirar en esa posición (y entra en el modo si no estaba) con lo que el jugador sabe del tile. */
export function mirar(posicion: PosicionLocal): void {
	const { player, setMirada } = useStore.getState();
	setMirada({ posicion: { ...posicion }, descripcion: describirParaElJugador(posicion, player) });
}

export function tileDelJugador(): Tile {
	return Mapa.obtenerTile(useStore.getState().player.posicion);
}

export function avisar(texto: string): void {
	useStore.getState().agregarMensajeALaConsola(MensajeConsola.aviso(texto));
}
