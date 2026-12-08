import Acciones from '../../../entidades/acciones/Acciones';
import { IdAccion, buscarAccion, ejecutarAccion } from '../../../entidades/acciones/accionesPosibles';
import { motivoParaNoCerrar } from '../../../entidades/acciones/Cerrar';
import { Direccion } from '../../../mapa/Direcciones';
import Mapa from '../../../mapa/Mapa';
import { PosicionLocal } from '../../../mapa/Posicion';
import Tile from '../../../mapa/Tile';
import { useStore } from '../../../store/store';
import { EventManager } from '../../../utils/event-manager/eventManager';
import { describirParaElJugador } from '../utils/describirTile';
import { MensajeConsola } from '../utils/MensajeConsola';

/**
 * Lo que pide el jugador, sea con una tecla, un botón o un menú. Las acciones pasan por
 * `EventManager.accionDelJugador`, que las ignora si no es su turno; si una no se puede, la consola dice por qué.
 */

/**
 * Hace la acción del jugador sobre el tile (ver `accionesPosibles`) o, si no se puede, dice por qué en la consola,
 * sin consumir el turno. Fuera del turno del jugador no hace nada.
 */
export function intentar(tile: Tile, id: IdAccion): void {
	if (!EventManager.esTurnoDelJugador()) return;
	const { motivo } = buscarAccion(useStore.getState().player, tile, id);
	if (motivo) {
		avisar(motivo);
		return;
	}
	EventManager.accionDelJugador((jugador) => ejecutarAccion(jugador, tile, id));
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
	const abiertas = Mapa.obtenerTilesAdyacentes(player.posicion).filter((tile) => tile.terreno?.cerrar);
	const puertas = abiertas.filter((tile) => !motivoParaNoCerrar(player, tile));
	if (puertas.length === 0) {
		avisar(abiertas.length ? motivoParaNoCerrar(player, abiertas[0]) : 'No hay ninguna puerta abierta al lado.');
	} else if (puertas.length === 1) {
		EventManager.accionDelJugador((jugador) => Acciones.cerrar(jugador, puertas[0]));
	} else {
		setAccionPendiente({ accion: 'cerrar', pregunta: '¿Qué puerta cierras?' });
	}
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
