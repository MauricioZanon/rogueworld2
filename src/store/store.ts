import create from 'zustand';
import Entidad from '../entidades/Entidad';
import { MensajeConsola } from '../vistas/gamescreen/utils/MensajeConsola';
import { PosicionLocal } from '../mapa/Posicion';
import { Tiempo } from '../utils/tiempo/Tiempo';

export type SaludJugador = { actual: number; max: number };

/** El modo mirar: el tile bajo el cursor y lo que el jugador sabe de él (`describirTile`). */
export type Mirada = { posicion: PosicionLocal; descripcion: string[] };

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
};

export const useStore = create<State>((set) => ({
	player: null as Entidad,
	usarComoPlayer: (nuevoPlayer: Entidad) => set(() => ({ player: nuevoPlayer })),
	mensajesConsola: [],
	// Devuelve el estado nuevo sin mutar el anterior: Zustand compara referencias para avisar a los suscriptores.
	agregarMensajeALaConsola: (nuevoMensaje: MensajeConsola) => set((state) => ({
		mensajesConsola: [nuevoMensaje, ...state.mensajesConsola],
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
}));