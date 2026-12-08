import { ContadorDeInstancias } from '../../entidades/contadorDeInstancias';
import EntidadFactory from '../../entidades/EntidadFactory';
import { crearMundoInicial } from '../../mapa/builder/WorldBuilder';
import Mapa from '../../mapa/Mapa';
import { useStore } from '../../store/store';
import { EventManager } from '../event-manager/eventManager';
import { Tiempo } from '../tiempo/Tiempo';

/**
 * Descarta todo el estado de la partida anterior (singletons y consola) y arma una nueva:
 * un jugador nuevo, el mundo inicial y su FOV.
 */
export function comenzarNuevaPartida(): void {
	// Sin esto, el jugador y los goblins de una partida anterior seguirían en la cola de turnos.
	EventManager.reiniciar();
	Mapa.reiniciar();
	Tiempo.reiniciar();
	ContadorDeInstancias.reiniciar();
	useStore.getState().vaciarConsola();
	useStore.getState().setMirada(null);
	useStore.getState().setAccionPendiente(null);
	useStore.getState().setVentana(null);
	useStore.getState().setTooltip(null);
	// El jugador se crea después de reiniciar el EventManager: crearEntidad lo agrega a la cola.
	const jugador = EntidadFactory.crearEntidad('jugador');
	useStore.getState().usarComoPlayer(jugador);
	// Ubica al jugador y calcula su FOV.
	crearMundoInicial(jugador);
}
