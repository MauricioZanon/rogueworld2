import create from 'zustand';
import Entidad from '../entidades/Entidad';
import { MensajeConsola } from '../vistas/gamescreen/utils/MensajeConsola';
import { PosicionLocal } from '../mapa/Posicion';
import { Tiempo } from '../utils/tiempo/Tiempo';

export type SaludJugador = { actual: number; max: number };

/** El modo mirar: el tile bajo el cursor y lo que el jugador sabe de él (`describirTile`). */
export type Mirada = { posicion: PosicionLocal; descripcion: string[] };

/** Un item del inventario, como lo muestra su ventana; la letra, si tiene (no alcanzan para todos). */
export type ItemMostrado = { letra?: string; nombre: string; simbolo: string; color: string };

/**
 * El inventario abierto: `ver` (tecla i) o `soltar` (tecla d: elegir un item lo suelta), con lo que muestra. Mientras
 * está abierto el juego está en pausa, así que su contenido solo cambia por lo que se haga en la ventana.
 */
export type VistaInventario = { modo: 'ver' | 'soltar'; items: ItemMostrado[]; peso: number; pesoMaximo: number };

/**
 * La ventana abierta sobre el mapa (`CapaDeVentanas`): el inventario o la pregunta de si abandonar la partida
 * (Escape). Mientras hay una, el juego está en pausa (`avanzarElJuego`) y la ventana es la dueña del teclado.
 */
export type VentanaAbierta = ({ tipo: 'inventario' } & VistaInventario) | { tipo: 'abandonar' };

/** Una acción del jugador que espera una dirección del numpad (por ejemplo, qué puerta cerrar), con lo que se le pide. */
export type AccionPendiente = { accion: 'cerrar'; pregunta: string };

type State = {
	player: Entidad,
	usarComoPlayer: (nuevoPlayer: Entidad) => void,
	mensajesConsola: Array<MensajeConsola>,
	agregarMensajeALaConsola: (nuevoMensaje: MensajeConsola) => void,
	vaciarConsola: () => void,

	centroPantalla: PosicionLocal;
	setCentroPantalla: (nuevoCentro: PosicionLocal) => void;

	/** La hora del juego que muestra el sidebar (`Tiempo.obtenerHora()`), copiada por el game loop. */
	hora: string;
	setHora: (nuevaHora: string) => void;

	/** Copia de `player.statsComp.salud`, que cambia fuera de React (por ejemplo, cuando lo atacan). */
	saludJugador: SaludJugador;
	setSaludJugador: (salud: SaludJugador) => void;

	/** Copia de `EventManager.partidaTerminada()`: murió el jugador. */
	partidaTerminada: boolean;
	setPartidaTerminada: (terminada: boolean) => void;

	/** El modo mirar (tecla l), o `null` si no está activo. */
	mirada: Mirada | null;
	setMirada: (mirada: Mirada | null) => void;

	/** La acción que espera una dirección, o `null`. Mientras hay una, el numpad elige la dirección. */
	accionPendiente: AccionPendiente | null;
	setAccionPendiente: (accion: AccionPendiente | null) => void;

	/** La ventana abierta, o `null`. */
	ventana: VentanaAbierta | null;
	setVentana: (ventana: VentanaAbierta | null) => void;

	/** Los nombres de los items del tile del jugador (el de arriba primero), copiados por el game loop. */
	itemsAqui: string[];
	setItemsAqui: (items: string[]) => void;
};

/** Los mensajes más viejos que estos se descartan: la consola no crece sin límite. */
export const MAX_MENSAJES_CONSOLA = 100;

export const useStore = create<State>((set) => ({
	player: null as Entidad,
	usarComoPlayer: (nuevoPlayer: Entidad) => set(() => ({ player: nuevoPlayer })),
	mensajesConsola: [],
	// Devuelve el estado nuevo sin mutar el anterior: Zustand compara referencias para avisar a los suscriptores.
	agregarMensajeALaConsola: (nuevoMensaje: MensajeConsola) => set((state) => ({
		mensajesConsola: [nuevoMensaje, ...state.mensajesConsola.slice(0, MAX_MENSAJES_CONSOLA - 1)],
	})),
	vaciarConsola: () => set(() => ({ mensajesConsola: [] })),

	centroPantalla: { tx: 0, ty: 0, cx: 0, cy: 0, cz: 0 } as PosicionLocal,
	setCentroPantalla: (nuevoCentro: PosicionLocal) => set(() => ({ centroPantalla: nuevoCentro })),

	hora: Tiempo.obtenerHora(),
	setHora: (nuevaHora: string) => set(() => ({ hora: nuevaHora })),

	saludJugador: { actual: 0, max: 0 },
	setSaludJugador: (salud: SaludJugador) => set(() => ({ saludJugador: salud })),

	partidaTerminada: false,
	setPartidaTerminada: (terminada: boolean) => set(() => ({ partidaTerminada: terminada })),

	mirada: null,
	setMirada: (mirada: Mirada | null) => set(() => ({ mirada })),

	accionPendiente: null,
	setAccionPendiente: (accionPendiente: AccionPendiente | null) => set(() => ({ accionPendiente })),

	ventana: null,
	setVentana: (ventana: VentanaAbierta | null) => set(() => ({ ventana })),

	itemsAqui: [],
	setItemsAqui: (itemsAqui: string[]) => set(() => ({ itemsAqui })),
}));