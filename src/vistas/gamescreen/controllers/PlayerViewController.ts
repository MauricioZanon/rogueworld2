import Acciones from '../../../entidades/acciones/Acciones';
import { ejecutarAccion } from '../../../entidades/acciones/accionesPosibles';
import Mapa from '../../../mapa/Mapa';
import { aplicarDireccion } from '../../../mapa/Posicion';
import Tile from '../../../mapa/Tile';
import { useStore } from '../../../store/store';
import { EventManager } from '../../../utils/event-manager/eventManager';
import { mirar } from './accionesDelJugador';
import { COMANDOS } from './comandos';
import { TECLA_SALIR, comandoDeTecla, direccionDeTecla, teclaDeEvento } from './teclas';

/**
 * Traduce el teclado y los clics en acciones del jugador. Cada tecla es de un comando (`teclas.ts`), y lo que hace
 * cada comando está en `comandos.ts`. Los modos (mirar, una dirección pendiente) se quedan con todas las teclas
 * mientras están activos. Es el dueño del teclado de abajo (`vistas/componentes/teclado.ts`): con una ventana abierta
 * (el inventario, una pregunta) no recibe ninguna tecla.
 */
export default class PlayerViewController {

	/**
	 * Escape sale del modo en que se está; sin ninguno, pregunta si abandonar la partida (VENT-6) y, con la partida
	 * terminada, vuelve al menú sin preguntar (`volverAlMenu`, que da la pantalla: el controlador no conoce el router).
	 */
	public static resolverKeyDown(evento: KeyboardEvent, volverAlMenu: () => void = () => undefined): void {
		// Los atajos con ctrl, alt o meta son del navegador o de Electron (por ejemplo, abrir las devtools).
		if (evento.ctrlKey || evento.altKey || evento.metaKey) return;
		const tecla = teclaDeEvento(evento);

		if (tecla === TECLA_SALIR && EventManager.partidaTerminada()) {
			volverAlMenu();
			return;
		}
		if (useStore.getState().mirada) {
			PlayerViewController.resolverKeyDownMirando(tecla);
			return;
		}
		if (useStore.getState().accionPendiente) {
			PlayerViewController.resolverDireccionPendiente(tecla);
			return;
		}
		if (tecla === TECLA_SALIR) {
			useStore.getState().setVentana({ tipo: 'abandonar' });
			return;
		}

		const comando = comandoDeTecla(tecla);
		if (comando) {
			COMANDOS[comando].ejecutar();
		}
	}

	/** Pidiendo una dirección: una tecla de movimiento la elige y ejecuta la acción; cualquier otra la cancela. */
	private static resolverDireccionPendiente(tecla: string): void {
		const { accionPendiente, setAccionPendiente } = useStore.getState();
		setAccionPendiente(null);
		const direccion = direccionDeTecla(tecla);
		if (!direccion || accionPendiente.accion !== 'cerrar') return;
		EventManager.accionDelJugador((jugador) => Acciones.cerrar(jugador, Mapa.obtenerTile(jugador.posicion, direccion)));
	}

	/**
	 * El modo mirar: las teclas de movimiento mueven el cursor en vez de al jugador, y la de mirar o Escape salen.
	 * Mirar no consume el turno, y mientras se mira el jugador no actúa (el resto de las teclas no hace nada).
	 */
	private static resolverKeyDownMirando(tecla: string): void {
		const direccion = direccionDeTecla(tecla);
		if (direccion) {
			mirar(aplicarDireccion(useStore.getState().mirada.posicion, direccion));
		} else if (tecla === TECLA_SALIR || comandoDeTecla(tecla) === 'mirar') {
			useStore.getState().setMirada(null);
		}
	}

	/**
	 * Camina hasta el tile (`ejecutarAccion` con `caminar`): el jugador sigue el camino en sus próximos turnos. Si no
	 * hay camino, no hace nada. Solo por tiles que el jugador vio alguna vez (`visionComp.memoria`, que incluye los
	 * visibles): un clic en la oscuridad no hace nada, y el camino no revela el terreno que no se vio.
	 * En el modo mirar, en cambio, mueve el cursor a ese tile.
	 */
	public static resolverClick(tileDestino: Tile): void {
		if (useStore.getState().mirada) {
			mirar(tileDestino.posicion);
			return;
		}
		ejecutarAccion(useStore.getState().player, tileDestino, 'caminar');
	}

}
