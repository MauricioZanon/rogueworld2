import Acciones from '../../../entidades/acciones/Acciones';
import Entidad from '../../../entidades/Entidad';
import EntidadFactory from '../../../entidades/EntidadFactory';
import { Direccion, ESTE, NORESTE, NOROESTE, NORTE, OESTE, SUDESTE, SUDOESTE, SUR } from '../../../mapa/Direcciones';
import Mapa from '../../../mapa/Mapa';
import { obtenerGlobal, obtenerLocal } from '../../../mapa/Posicion';
import Tile from '../../../mapa/Tile';
import { useStore } from '../../../store/store';
import { EventManager } from '../../../utils/event-manager/eventManager';
import { aStar } from '../../../utils/path-finding/AStar';
import { MensajeConsola } from '../utils/MensajeConsola';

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
			case 'Space':
				EventManager.accionDelJugador(PlayerViewController.crearParedDePrueba);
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

	/** Debug: pone una pared bajo el jugador y escribe mensajes de prueba. No consume el turno. */
	private static crearParedDePrueba(jugador: Entidad): boolean {
		Mapa.obtenerTile(jugador.posicion).terreno = EntidadFactory.crearEntidad('brick wall');
		const mensaje: MensajeConsola = new MensajeConsola();
		mensaje.agregar({ texto: 'Mensaje', estilos: { color: 'red', fontWeight: 'bold' } },
			{ texto: 'Mensaje', estilos: { color: 'purple', fontWeight: 'bold' } },
			{ texto: 'Mensaje', estilos: { color: 'green', fontWeight: 'bold' } },
			{ texto: 'Mensaje', estilos: { color: 'yellow', fontWeight: 'bold' } },
			{ texto: 'Mensaje', estilos: { color: 'blue', fontWeight: 'bold' } },
			{ texto: 'Mensaje' });
		useStore.getState().agregarMensajeALaConsola(mensaje);
		return false;
	}

}
