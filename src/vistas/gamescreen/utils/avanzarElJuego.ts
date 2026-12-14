import { useStore } from '../../../store/store';
import { EventManager } from '../../../utils/event-manager/eventManager';
import { Opciones, PASOS_POR_VELOCIDAD } from '../../../utils/opciones/Opciones';

/**
 * Cuánto tiempo real de cada frame (a 15 por segundo, uno cada 66 ms) puede llevarse el mundo durante una actividad:
 * el resto queda para dibujar. Así la pantalla no se traba en una máquina lenta o con muchos actores (RIT-5).
 */
export const PRESUPUESTO_POR_FRAME_MS = 40;

/**
 * El paso del game loop: hace actuar a las entidades hasta que le toca al jugador (`EventManager.avanzar`), salvo con
 * una ventana abierta, que pone el juego en pausa (VENT-2): nadie actúa y el jugador no sigue su camino ni su
 * actividad. Durante una actividad, el jugador da los pasos de la velocidad elegida en las opciones: como se dibuja
 * cada frame, el mundo se ve pasar acelerado.
 */
export function avanzarElJuego(): void {
	// El cursor del menú de debug también pausa (DBGM-1 de `specs/archivo/menu-de-debug.md`): cierra la ventana para que se vea el mapa.
	const { ventana, cursorDebug } = useStore.getState();
	if (ventana || cursorDebug) return;
	EventManager.avanzar({
		pasosDeActividad: PASOS_POR_VELOCIDAD[Opciones.velocidadDeActividades()],
		presupuestoMs: PRESUPUESTO_POR_FRAME_MS,
	});
}
