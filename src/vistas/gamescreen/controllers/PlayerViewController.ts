import Acciones from '../../../entidades/acciones/Acciones';
import Mapa from '../../../mapa/Mapa';
import { aplicarDireccion, sonIguales } from '../../../mapa/Posicion';
import Tile from '../../../mapa/Tile';
import { PuntoEnElMapa, useStore } from '../../../store/store';
import { EventManager } from '../../../utils/event-manager/eventManager';
import { Actividades } from '../../../entidades/actividades/Actividades';
import { detenerActividad, hacerAccionPorDefecto, intentar, minarHacia, mirar } from './accionesDelJugador';
import { apuntarA, cancelarApuntado, comandosDelApuntado, confirmarApuntado, moverCursor, siguienteObjetivo } from './apuntar';
import { COMANDOS } from './comandos';
import { examinar } from './controlEnciclopedia';
import { cancelarCursorDebug, confirmarCursorDebug, moverCursorDebug, ponerCursorDebug } from './controlDebug';
import {
	cancelarConstruccion, confirmarConstruccion, moverCursorDeConstruccion, ponerCursorDeConstruccion, siguienteLugar
} from './construir';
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

		// El cursor del menú de debug va primero: también se usa con la partida terminada (revivir, ver el mapa).
		if (useStore.getState().cursorDebug) {
			PlayerViewController.resolverKeyDownCursorDebug(tecla);
			return;
		}
		if (tecla === TECLA_SALIR && EventManager.partidaTerminada()) {
			volverAlMenu();
			return;
		}
		if (useStore.getState().mirada) {
			PlayerViewController.resolverKeyDownMirando(tecla);
			return;
		}
		if (useStore.getState().apuntado) {
			PlayerViewController.resolverKeyDownApuntando(tecla, evento);
			return;
		}
		if (useStore.getState().construccion) {
			PlayerViewController.resolverKeyDownConstruyendo(tecla, evento);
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

	/**
	 * Pidiendo una dirección: una tecla de movimiento la elige y ejecuta la acción; cualquier otra la cancela. Para
	 * recolectar, desarmar e interactuar, la de esperar elige el propio tile.
	 */
	private static resolverDireccionPendiente(tecla: string): void {
		const { accionPendiente, setAccionPendiente, player } = useStore.getState();
		setAccionPendiente(null);
		const direccion = direccionDeTecla(tecla);
		const { accion } = accionPendiente;
		if (accion === 'recolectar' || accion === 'desarmar' || accion === 'interactuar') {
			if (!direccion && comandoDeTecla(tecla) !== 'esperar') return;
			const tile = direccion ? Mapa.obtenerTile(player.posicion, direccion) : Mapa.obtenerTile(player.posicion);
			if (accion === 'interactuar') abrirMenuContextual(tile);
			else intentar(tile, accion);
			return;
		}
		if (!direccion) return;
		if (accion === 'minar') {
			minarHacia(direccion);
			return;
		}
		EventManager.accionDelJugador((jugador) => {
			const tile = Mapa.obtenerTile(jugador.posicion, direccion);
			return accionPendiente.accion === 'cerrar' ? Acciones.cerrar(jugador, tile) : Acciones.incendiar(jugador, tile);
		});
	}

	/**
	 * El modo mirar: las teclas de movimiento mueven el cursor en vez de al jugador, y la de mirar o Escape salen. La de la
	 * enciclopedia examina lo que está bajo el cursor (ENCV-4 de `specs/archivo/25-ayuda-en-el-juego.md`).
	 * Mirar no consume el turno, y mientras se mira el jugador no actúa (el resto de las teclas no hace nada).
	 */
	private static resolverKeyDownMirando(tecla: string): void {
		const direccion = direccionDeTecla(tecla);
		if (direccion) {
			mirar(aplicarDireccion(useStore.getState().mirada.posicion, direccion));
		} else if (comandoDeTecla(tecla) === 'enciclopedia') {
			examinar(useStore.getState().mirada.posicion);
		} else if (tecla === TECLA_SALIR || comandoDeTecla(tecla) === 'mirar') {
			useStore.getState().setMirada(null);
		}
	}

	/** Las teclas del modo apuntar que no son de ningún comando: confirmar y pasar al siguiente objetivo. */
	public static readonly TECLA_CONFIRMAR = 'Enter';
	public static readonly TECLA_SIGUIENTE_OBJETIVO = 'Tab';

	/**
	 * El modo apuntar (APU-4 de `specs/archivo/13-ataques-a-distancia.md`): las teclas de movimiento mueven el cursor, Tab pasa al
	 * siguiente enemigo visible, Enter o una tecla del comando (disparar o arrojar) confirman y Escape sale. El resto no
	 * hace nada.
	 */
	private static resolverKeyDownApuntando(tecla: string, evento: KeyboardEvent): void {
		const { apuntado } = useStore.getState();
		const direccion = direccionDeTecla(tecla);
		if (direccion) {
			moverCursor(direccion);
		} else if (tecla === PlayerViewController.TECLA_SIGUIENTE_OBJETIVO) {
			// Que Tab no mueva el foco del navegador.
			evento.preventDefault?.();
			siguienteObjetivo();
		} else if (tecla === PlayerViewController.TECLA_CONFIRMAR || comandosDelApuntado(apuntado).some((comando) => comando === comandoDeTecla(tecla))) {
			confirmarApuntado();
		} else if (tecla === TECLA_SALIR) {
			cancelarApuntado();
		}
	}

	/**
	 * El modo construir (CONI-3 de `specs/archivo/23-construccion-y-muebles.md`): una tecla de movimiento lleva el cursor a ese lado del
	 * jugador (y, si ya estaba ahí, confirma), Tab pasa al lugar siguiente, Enter o la tecla del comando construir confirman
	 * y Escape sale. El resto no hace nada.
	 */
	private static resolverKeyDownConstruyendo(tecla: string, evento: KeyboardEvent): void {
		const direccion = direccionDeTecla(tecla);
		if (direccion) {
			moverCursorDeConstruccion(direccion);
		} else if (tecla === PlayerViewController.TECLA_SIGUIENTE_OBJETIVO) {
			evento.preventDefault?.();
			siguienteLugar();
		} else if (tecla === PlayerViewController.TECLA_CONFIRMAR || comandoDeTecla(tecla) === 'construir') {
			confirmarConstruccion();
		} else if (tecla === TECLA_SALIR) {
			cancelarConstruccion();
		}
	}

	/**
	 * El cursor del menú de debug (DBGM-1 de `specs/archivo/menu-de-debug.md`): las teclas de movimiento lo mueven, Enter elige y Escape
	 * vuelve al menú. El resto no hace nada.
	 */
	private static resolverKeyDownCursorDebug(tecla: string): void {
		const direccion = direccionDeTecla(tecla);
		if (direccion) {
			moverCursorDebug(direccion);
		} else if (tecla === PlayerViewController.TECLA_CONFIRMAR) {
			confirmarCursorDebug();
		} else if (tecla === TECLA_SALIR) {
			cancelarCursorDebug();
		}
	}

	/** El puntero pasó a otro tile del mapa: apuntando (APU-5), construyendo (CONI-3) o con el cursor del debug, el cursor lo sigue. */
	public static resolverPunteroSobre(tile: Tile): void {
		const { apuntado, construccion, cursorDebug } = useStore.getState();
		if (cursorDebug && !sonIguales(cursorDebug.posicion, tile.posicion)) {
			ponerCursorDebug(tile.posicion);
		}
		if (apuntado && !sonIguales(apuntado.posicion, tile.posicion)) {
			apuntarA(tile.posicion);
		}
		if (construccion && !sonIguales(construccion.posicion, tile.posicion)) {
			ponerCursorDeConstruccion(tile.posicion);
		}
	}

	/**
	 * El clic izquierdo (MOUSE-1): la acción por defecto del tile (atacar al lado, abrir una puerta, recoger, caminar
	 * hasta ahí...) o, si no hay, el motivo en la consola. Caminar asigna el camino, que el jugador sigue en sus próximos
	 * turnos, solo por tiles que vio alguna vez: un clic en la oscuridad no hace nada, y el camino no revela el terreno
	 * que no se vio. En el modo mirar, en cambio, mueve el cursor a ese tile.
	 */
	public static resolverClick(tileDestino: Tile): void {
		if (useStore.getState().cursorDebug) {
			// Con el cursor del debug, el clic lo pone en el tile y elige (DBGM-1).
			ponerCursorDebug(tileDestino.posicion);
			confirmarCursorDebug();
			return;
		}
		if (useStore.getState().apuntado) {
			// Apuntando, el clic pone el cursor y confirma (APU-5).
			apuntarA(tileDestino.posicion);
			confirmarApuntado();
			return;
		}
		if (useStore.getState().construccion) {
			// Construyendo, el clic pone el cursor y confirma (CONI-3).
			ponerCursorDeConstruccion(tileDestino.posicion);
			confirmarConstruccion();
			return;
		}
		if (useStore.getState().mirada) {
			mirar(tileDestino.posicion);
			return;
		}
		hacerAccionPorDefecto(tileDestino);
	}

	/**
	 * Un comando pedido con un botón (los de hechizos) o desde el menú de acciones (PANT-3): lo mismo que su tecla. Un clic sale del modo en que se está
	 * (mirar, una dirección pendiente) y hace el comando, salvo Mirar en el modo mirar, que solo sale (como su tecla).
	 */
	public static resolverBoton(id: IdComando): void {
		const { mirada, apuntado, construccion, accionPendiente, cursorDebug, setMirada, setAccionPendiente, setCursorDebug } = useStore.getState();
		if (accionPendiente) setAccionPendiente(null);
		if (cursorDebug) setCursorDebug(null);
		if (construccion) {
			cancelarConstruccion();
			if (id === 'construir') return;
		}
		if (apuntado) {
			cancelarApuntado();
			if (comandosDelApuntado(apuntado).includes(id)) return;
		}
		if (mirada) {
			setMirada(null);
			if (id === 'mirar') return;
		}
		COMANDOS[id].ejecutar();
	}

	/** El clic derecho (MOUSE-2): el menú contextual del tile, junto al cursor (`punto`); apuntando, sale del modo. */
	public static resolverClickDerecho(tile: Tile, punto: PuntoEnElMapa): void {
		// Apuntando, construyendo o con el cursor del debug, el clic derecho sale del modo (APU-5, CONI-3, DBGM-1).
		if (useStore.getState().cursorDebug) {
			cancelarCursorDebug();
			return;
		}
		if (useStore.getState().apuntado) {
			cancelarApuntado();
			return;
		}
		if (useStore.getState().construccion) {
			cancelarConstruccion();
			return;
		}
		abrirMenuContextual(tile, punto);
	}

}
