import Acciones from '../../../entidades/acciones/Acciones';
import Mapa from '../../../mapa/Mapa';
import { aplicarDireccion } from '../../../mapa/Posicion';
import Tile from '../../../mapa/Tile';
import { PuntoEnElMapa, useStore } from '../../../store/store';
import { EventManager } from '../../../utils/event-manager/eventManager';
import { Actividades } from '../../../entidades/actividades/Actividades';
import { detenerActividad, hacerAccionPorDefecto, mirar } from './accionesDelJugador';
import { COMANDOS } from './comandos';
import { abrirMenuContextual } from './menuContextual';
import { IdComando, TECLA_SALIR, comandoDeTecla, direccionDeTecla, teclaDeEvento } from './teclas';

/**
 * Traduce el teclado y los clics en acciones del jugador. Cada tecla es de un comando (`teclas.ts`), y lo que hace
 * cada comando está en `comandos.ts`. Los modos (mirar, una dirección pendiente) se quedan con todas las teclas
 * mientras están activos. Es el dueño del teclado de abajo (`vistas/componentes/teclado.ts`): con una ventana abierta
 * (el inventario, una pregunta) no recibe ninguna tecla.
 */
export default class PlayerViewController {

	/**
	 * Escape sale del modo en que se está; sin ninguno, detiene la actividad en curso (ACTI-5) o, si no hay, pregunta si
	 * guardar la partida y volver al menú (VENT-6, PART-4) y, con la partida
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
			// Con una actividad en curso, Escape la detiene (ACTI-5); si no, pregunta si guardar la partida y volver al menú.
			if (Actividades.enCurso(useStore.getState().player)) {
				detenerActividad();
			} else {
				useStore.getState().setVentana({ tipo: 'abandonar' });
			}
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
	 * El clic izquierdo (MOUSE-1): la acción por defecto del tile (atacar al lado, abrir una puerta, recoger, caminar
	 * hasta ahí...) o, si no hay, el motivo en la consola. Caminar asigna el camino, que el jugador sigue en sus próximos
	 * turnos, solo por tiles que vio alguna vez: un clic en la oscuridad no hace nada, y el camino no revela el terreno
	 * que no se vio. En el modo mirar, en cambio, mueve el cursor a ese tile.
	 */
	public static resolverClick(tileDestino: Tile): void {
		if (useStore.getState().mirada) {
			mirar(tileDestino.posicion);
			return;
		}
		hacerAccionPorDefecto(tileDestino);
	}

	/**
	 * Un botón de la barra de acciones (PANT-3): el mismo comando que su tecla. Un clic sale del modo en que se está
	 * (mirar, una dirección pendiente) y hace el comando, salvo Mirar en el modo mirar, que solo sale (como su tecla).
	 */
	public static resolverBoton(id: IdComando): void {
		const { mirada, accionPendiente, setMirada, setAccionPendiente } = useStore.getState();
		if (accionPendiente) setAccionPendiente(null);
		if (mirada) {
			setMirada(null);
			if (id === 'mirar') return;
		}
		COMANDOS[id].ejecutar();
	}

	/** El clic derecho (MOUSE-2): el menú contextual del tile, junto al cursor (`punto`). */
	public static resolverClickDerecho(tile: Tile, punto: PuntoEnElMapa): void {
		abrirMenuContextual(tile, punto);
	}

}
