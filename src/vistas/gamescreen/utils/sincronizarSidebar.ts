import { sonIguales } from '../../../mapa/Posicion';
import { useStore } from '../../../store/store';
import { EventManager } from '../../../utils/event-manager/eventManager';
import { Tiempo } from '../../../utils/tiempo/Tiempo';
import { describirParaElJugador } from './describirTile';

/**
 * Copia al store lo que muestra el sidebar y cambia fuera de React: la posición y la vida del jugador,
 * la hora del juego, si la partida terminó y lo que hay en el tile que se mira. Lo llama el game loop en cada frame.
 * Solo actualiza lo que cambió: así React no re-renderiza el sidebar en cada frame.
 */
export function sincronizarSidebar(): void {
	const estado = useStore.getState();
	const { player } = estado;
	if (player?.posicion && !sonIguales(player.posicion, estado.centroPantalla)) {
		estado.setCentroPantalla({ ...player.posicion });
	}
	const salud = player?.statsComp?.salud;
	if (salud && (salud.actual !== estado.saludJugador.actual || salud.max !== estado.saludJugador.max)) {
		estado.setSaludJugador({ actual: salud.actual, max: salud.max });
	}
	const horaActual = Tiempo.obtenerHora();
	if (horaActual !== estado.hora) {
		estado.setHora(horaActual);
	}
	if (EventManager.partidaTerminada() !== estado.partidaTerminada) {
		estado.setPartidaTerminada(EventManager.partidaTerminada());
	}
	sincronizarMirada();
}

/**
 * Lo que hay en el tile que se está mirando puede cambiar sin mover el cursor (por ejemplo, si el jugador sigue
 * un camino y cambia lo que ve). Si el jugador murió, sale del modo mirar.
 */
function sincronizarMirada(): void {
	const { mirada, player, setMirada } = useStore.getState();
	if (!mirada) return;
	if (EventManager.partidaTerminada()) {
		setMirada(null);
		return;
	}
	const descripcion = describirParaElJugador(mirada.posicion, player);
	if (descripcion.join('\n') !== mirada.descripcion.join('\n')) {
		setMirada({ ...mirada, descripcion });
	}
}
