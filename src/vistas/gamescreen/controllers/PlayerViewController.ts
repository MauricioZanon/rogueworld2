import Acciones from '../../../entidades/acciones/Acciones';
import { Direccion, ESTE, NORESTE, NOROESTE, NORTE, OESTE, SUDESTE, SUDOESTE, SUR } from '../../../mapa/Direcciones';
import Mapa from '../../../mapa/Mapa';
import { obtenerGlobal, obtenerLocal } from '../../../mapa/Posicion';
import Tile from '../../../mapa/Tile';
import { useStore } from '../../../store/store';
import { EventManager } from '../../../utils/event-manager/eventManager';
import { aStar } from '../../../utils/path-finding/AStar';

const DIRECCIONES_NUMPAD: Record<string, Direccion> = {
	Numpad1: SUDOESTE,
	Numpad2: SUR,
	Numpad3: SUDESTE,
	Numpad4: OESTE,
	Numpad6: ESTE,
	Numpad7: NOROESTE,
	Numpad8: NORTE,
	Numpad9: NORESTE,
};

/**
 * Traduce el teclado y los clics en acciones del jugador. Las acciones pasan por `EventManager.accionDelJugador`,
 * que las ignora si no es el turno del jugador.
 */
export default class PlayerViewController {

	public static resolverKeyDown(evento: KeyboardEvent): void {
		const direccion = DIRECCIONES_NUMPAD[evento.code];
		if (direccion) {
			EventManager.accionDelJugador((jugador) => Acciones.bump(jugador, direccion));
			return;
		}

		switch (evento.code) {
			case 'Numpad5':
				EventManager.accionDelJugador(Acciones.esperar);
				break;
			case 'Escape': {
				// cambiarVista("menu principal");
				break;
			}
			case 'IntlBackslash': {
				EventManager.accionDelJugador(evento.shiftKey ? Acciones.descender : Acciones.ascender);
				break;
			}
		}
	}

	/** Calcula un camino hasta el tile; el jugador lo sigue en sus próximos turnos. Si no hay camino, no hace nada. */
	public static resolverClick(tileDestino: Tile): void {
		const jugador = useStore.getState().player;
		const camino = aStar(obtenerGlobal(jugador.posicion), obtenerGlobal(tileDestino.posicion));
		if (camino) {
			jugador.movimientoComp.path = camino.map((posicion) => Mapa.obtenerTile(obtenerLocal(posicion)));
		}
	}

}
