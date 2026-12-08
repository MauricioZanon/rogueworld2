import Acciones from '../../../entidades/acciones/Acciones';
import { Direccion, ESTE, NORESTE, NOROESTE, NORTE, OESTE, SUDESTE, SUDOESTE, SUR } from '../../../mapa/Direcciones';
import Mapa from '../../../mapa/Mapa';
import { PosicionLocal, aplicarDireccion, obtenerGlobal, obtenerLocal } from '../../../mapa/Posicion';
import Tile from '../../../mapa/Tile';
import { useStore } from '../../../store/store';
import { EventManager } from '../../../utils/event-manager/eventManager';
import { aStar } from '../../../utils/path-finding/AStar';
import { describirParaElJugador } from '../utils/describirTile';
import { MensajeConsola } from '../utils/MensajeConsola';
import { puertasParaCerrar } from '../../../entidades/acciones/Cerrar';
import { abrirInventario, recogerItem, resolverKeyDownInventario } from './controlInventario';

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
 * que las ignora si no es el turno del jugador. Los modos (mirar, una dirección pendiente, el inventario abierto) se
 * quedan con todas las teclas mientras están activos. Lo del inventario está en `controlInventario.ts`.
 */
export default class PlayerViewController {

	public static resolverKeyDown(evento: KeyboardEvent): void {
		// Los atajos con ctrl, alt o meta son del navegador o de Electron (por ejemplo, abrir las devtools).
		if (evento.ctrlKey || evento.altKey || evento.metaKey) return;

		if (useStore.getState().mirada) {
			PlayerViewController.resolverKeyDownMirando(evento);
			return;
		}
		if (useStore.getState().accionPendiente) {
			PlayerViewController.resolverDireccionPendiente(evento);
			return;
		}
		if (useStore.getState().inventario) {
			resolverKeyDownInventario(evento);
			return;
		}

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
			case 'KeyL': {
				if (EventManager.partidaTerminada()) break;
				PlayerViewController.mirar(useStore.getState().player.posicion);
				break;
			}
			case 'KeyC': {
				PlayerViewController.cerrarPuerta();
				break;
			}
			case 'KeyG': {
				recogerItem();
				break;
			}
			case 'KeyI': {
				abrirInventario('ver');
				break;
			}
			case 'KeyD': {
				abrirInventario('soltar');
				break;
			}
		}
	}

	/**
	 * Cierra la única puerta abierta adyacente al jugador. Si hay varias, pide la dirección (ver
	 * `resolverDireccionPendiente`); si no hay ninguna, lo avisa en la consola.
	 */
	private static cerrarPuerta(): void {
		if (!EventManager.esTurnoDelJugador()) return;
		const { player, agregarMensajeALaConsola, setAccionPendiente } = useStore.getState();
		const puertas = puertasParaCerrar(player);
		if (puertas.length === 0) {
			agregarMensajeALaConsola(MensajeConsola.aviso('No hay ninguna puerta abierta al lado.'));
		} else if (puertas.length === 1) {
			EventManager.accionDelJugador((jugador) => Acciones.cerrar(jugador, puertas[0]));
		} else {
			setAccionPendiente({ accion: 'cerrar', pregunta: '¿Qué puerta cierras?' });
		}
	}

	/** Pidiendo una dirección: el numpad la elige y ejecuta la acción; Escape (o cualquier otra tecla) la cancela. */
	private static resolverDireccionPendiente(evento: KeyboardEvent): void {
		const { accionPendiente, setAccionPendiente } = useStore.getState();
		setAccionPendiente(null);
		const direccion = DIRECCIONES_NUMPAD[evento.code];
		if (!direccion || accionPendiente.accion !== 'cerrar') return;
		EventManager.accionDelJugador((jugador) => Acciones.cerrar(jugador, Mapa.obtenerTile(jugador.posicion, direccion)));
	}

	/**
	 * El modo mirar: el numpad mueve el cursor en vez de al jugador, y `l` o Escape salen. Mirar no consume el turno,
	 * y mientras se mira el jugador no actúa (el resto de las teclas no hace nada).
	 */
	private static resolverKeyDownMirando(evento: KeyboardEvent): void {
		const direccion = DIRECCIONES_NUMPAD[evento.code];
		if (direccion) {
			PlayerViewController.mirar(aplicarDireccion(useStore.getState().mirada.posicion, direccion));
		} else if (evento.code === 'KeyL' || evento.code === 'Escape') {
			useStore.getState().setMirada(null);
		}
	}

	/** Pone el cursor del modo mirar en esa posición (y entra en el modo si no estaba) con lo que el jugador sabe del tile. */
	private static mirar(posicion: PosicionLocal): void {
		const { player, setMirada } = useStore.getState();
		setMirada({ posicion: { ...posicion }, descripcion: describirParaElJugador(posicion, player) });
	}

	/**
	 * Calcula un camino hasta el tile; el jugador lo sigue en sus próximos turnos. Si no hay camino, no hace nada.
	 * Solo por tiles que el jugador vio alguna vez (`visionComp.memoria`, que incluye los visibles): un clic en
	 * la oscuridad no hace nada, y el camino no revela el terreno que no se vio.
	 * En el modo mirar, en cambio, mueve el cursor a ese tile.
	 */
	public static resolverClick(tileDestino: Tile): void {
		if (useStore.getState().mirada) {
			PlayerViewController.mirar(tileDestino.posicion);
			return;
		}
		const jugador = useStore.getState().player;
		const memoria = jugador.visionComp?.memoria;
		if (!memoria?.has(tileDestino)) return;
		const camino = aStar(obtenerGlobal(jugador.posicion), obtenerGlobal(tileDestino.posicion), {
			puedePasar: (tile) => memoria.has(tile),
			abrePuertas: jugador.flags.has('ABRE_PUERTAS'),
		});
		if (camino) {
			jugador.movimientoComp.path = camino.map((posicion) => Mapa.obtenerTile(obtenerLocal(posicion)));
		}
	}

}
