import type Entidad from '../../../entidades/Entidad';
import { buscarInterrupcion, observar } from '../../../entidades/vigilancia';
import { useStore } from '../../../store/store';
import { EventManager } from '../../../utils/event-manager/eventManager';
import { MensajeConsola } from '../utils/MensajeConsola';

/**
 * Un turno del jugador hecho desde una ventana que queda abierta (CTI-4 de `specs/archivo/24-contenedores.md`, ALDI-3 de
 * `specs/archivo/32-aldeas-npc-y-comercio.md`): la acción en el turno del jugador y, si lo consumió, los demás actúan hasta su turno
 * siguiente. Después, si murió, cierra la ventana; si apareció un enemigo o perdió vida, la cierra y lo dice, como el camino
 * del clic; si no, la vuelve a armar. Devuelve si la acción se hizo.
 */
export function turnoEnVentana(
	accion: (jugador: Entidad) => boolean,
	{ cerrar, refrescar }: { cerrar: () => void; refrescar: () => void }
): boolean {
	if (!EventManager.esTurnoDelJugador()) return false;
	const { player } = useStore.getState();
	const antes = observar(player);
	if (!EventManager.accionDelJugador(accion)) return false;
	EventManager.avanzar();
	if (EventManager.partidaTerminada()) {
		cerrar();
		return true;
	}
	const interrupcion = buscarInterrupcion(player, antes, observar(player));
	if (interrupcion) {
		cerrar();
		const nombre = interrupcion.enemigo?.nombreComp?.nombre ?? interrupcion.enemigo?.id;
		useStore.getState().agregarMensajeALaConsola(MensajeConsola.aviso(
			nombre ? `You stop: you see a ${ nombre }.` : 'You stop: you\'ve been hurt.'
		));
		return true;
	}
	refrescar();
	return true;
}
