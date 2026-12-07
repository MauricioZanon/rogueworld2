import { sonIguales } from '../../../mapa/Posicion';
import { useStore } from '../../../store/store';
import { Tiempo } from '../../../utils/tiempo/Tiempo';

/**
 * Copia al store lo que muestra el sidebar y cambia fuera de React: la posición del jugador (`centroPantalla`)
 * y la hora del juego. Lo llama el game loop en cada frame.
 * Solo actualiza lo que cambió: así React no re-renderiza el sidebar en cada frame.
 */
export function sincronizarSidebar(): void {
	const { player, centroPantalla, setCentroPantalla, hora, setHora } = useStore.getState();
	if (player?.posicion && !sonIguales(player.posicion, centroPantalla)) {
		setCentroPantalla({ ...player.posicion });
	}
	const horaActual = Tiempo.obtenerHora();
	if (horaActual !== hora) {
		setHora(horaActual);
	}
}
