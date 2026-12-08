import Mapa from '../../../mapa/Mapa';
import { sonIguales } from '../../../mapa/Posicion';
import { useStore } from '../../../store/store';
import { EventManager } from '../../../utils/event-manager/eventManager';
import { Tiempo } from '../../../utils/tiempo/Tiempo';
import { motivosDeLaBarra, sonLosMismosMotivos } from '../controllers/barraDeAcciones';
import { describirParaElJugador } from './describirTile';

/**
 * Copia al store lo que muestra el sidebar y cambia fuera de React: la posición y la vida del jugador,
 * la hora del juego, si la partida terminó, los items del tile del jugador, lo que hay en el tile que se mira y qué
 * botones de la barra de acciones se pueden usar. Lo llama el game loop en cada frame.
 * Solo actualiza lo que cambió: así React no re-renderiza el sidebar en cada frame.
 */
export function sincronizarSidebar(): void {
	const estado = useStore.getState();
	const { player } = estado;
	if (player?.posicion && !sonIguales(player.posicion, estado.centroPantalla)) {
		estado.setCentroPantalla({ ...player.posicion });
	}
	const salud = player?.statsComp?.salud;
	// Hacia arriba: con la regeneración la salud tiene decimales, y un jugador vivo nunca muestra 0.
	const saludVisible = salud ? Math.ceil(salud.actual) : 0;
	if (salud && (saludVisible !== estado.saludJugador.actual || salud.max !== estado.saludJugador.max)) {
		estado.setSaludJugador({ actual: saludVisible, max: salud.max });
	}
	const horaActual = Tiempo.obtenerHora();
	if (horaActual !== estado.hora) {
		estado.setHora(horaActual);
	}
	if (EventManager.partidaTerminada() !== estado.partidaTerminada) {
		estado.setPartidaTerminada(EventManager.partidaTerminada());
	}
	sincronizarItemsAqui();
	sincronizarMirada();
	sincronizarBarra();
}

/** Por qué no se puede usar cada botón de la barra: cambia con lo que hay en el tile del jugador y a su lado. */
function sincronizarBarra(): void {
	const estado = useStore.getState();
	const motivos = motivosDeLaBarra();
	if (!sonLosMismosMotivos(motivos, estado.motivosDeLaBarra)) {
		estado.setMotivosDeLaBarra(motivos);
	}
}

/** Los nombres de los items del tile del jugador, el de arriba primero: el jugador se dibuja encima y los tapa. */
function sincronizarItemsAqui(): void {
	const { player, itemsAqui, setItemsAqui } = useStore.getState();
	if (!player?.posicion) return;
	const nombres = [...Mapa.obtenerTile(player.posicion).items].reverse().map((item) => item.nombreComp.nombre);
	if (nombres.join('\n') !== itemsAqui.join('\n')) {
		setItemsAqui(nombres);
	}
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
