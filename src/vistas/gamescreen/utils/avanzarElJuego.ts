import { useStore } from '../../../store/store';
import { EventManager } from '../../../utils/event-manager/eventManager';

/**
 * El paso del game loop: hace actuar a las entidades hasta que le toca al jugador (`EventManager.avanzar`), salvo con
 * una ventana abierta, que pone el juego en pausa (VENT-2): nadie actúa y el jugador no sigue su camino.
 */
export function avanzarElJuego(): void {
	if (useStore.getState().ventana) return;
	EventManager.avanzar();
}
