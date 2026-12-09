import EntidadFactory from '../../entidades/EntidadFactory';
import { crearMundoInicial } from '../../mapa/builder/WorldBuilder';
import { useStore } from '../../store/store';
import { restaurarPartida } from './guardado';
import { ModoDePartida, obtenerModo, usarModo } from './modo';
import { reiniciarEstadoDePartida } from './reiniciarPartida';

/**
 * Descarta todo el estado de la partida anterior (singletons y consola) y arma una nueva en ese modo:
 * un jugador nuevo, el mundo inicial y su FOV. No la guarda (ver `Partida.empezarNueva`).
 */
export function comenzarNuevaPartida(modo: ModoDePartida = 'normal'): void {
	reiniciarEstadoDePartida();
	usarModo(modo);
	reiniciarVista(modo);
	// El jugador se crea después de reiniciar el EventManager: crearEntidad lo agrega a la cola.
	const jugador = EntidadFactory.crearEntidad('jugador');
	useStore.getState().usarComoPlayer(jugador);
	// Ubica al jugador y calcula su FOV.
	crearMundoInicial(jugador);
}

/**
 * Reemplaza la partida en curso por una guardada (los datos de `capturarPartida`, ya leídos del texto) y deja la vista
 * como al empezar una. Si los datos no sirven, lanza el error de `restaurarPartida` y no queda ninguna partida en curso
 * (el store queda sin jugador).
 */
export function cargarPartida(datos: unknown): void {
	let jugador;
	try {
		jugador = restaurarPartida(datos);
	} catch (error) {
		useStore.getState().usarComoPlayer(null);
		throw error;
	}
	reiniciarVista(obtenerModo());
	useStore.getState().usarComoPlayer(jugador);
}

/** La vista de una partida que empieza: sin mensajes, sin modos ni ventanas abiertas. */
function reiniciarVista(modo: ModoDePartida): void {
	const estado = useStore.getState();
	estado.vaciarConsola();
	estado.setMirada(null);
	estado.setApuntado(null);
	estado.setAccionPendiente(null);
	estado.setVentana(null);
	estado.setTooltip(null);
	estado.setPartidaTerminada(false);
	estado.setModoDePartida(modo);
}
