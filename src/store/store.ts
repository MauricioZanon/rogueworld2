import create from 'zustand';
import { NombreVista } from '../App';
import Entidad from '../entidades/Entidad';
import { MensajeConsola } from '../vistas/gamescreen/utils/MensajeConsola';
import { PosicionLocal } from '../mapa/Posicion';
import { Tiempo } from '../utils/tiempo/Tiempo';

type State = {
	player: Entidad,
	usarComoPlayer: (nuevoPlayer: Entidad) => void,
	mensajesConsola: Array<MensajeConsola>,
	agregarMensajeALaConsola: (nuevoMensaje: MensajeConsola) => void,
	vistaActual: NombreVista;

	centroPantalla: PosicionLocal;
	setCentroPantalla: (nuevoCentro: PosicionLocal) => void;

	/** La hora del juego que muestra el sidebar (`Tiempo.obtenerHora()`), copiada por el game loop. */
	hora: string;
	setHora: (nuevaHora: string) => void;
};

export const useStore = create<State>((set) => ({
	player: null as Entidad,
	usarComoPlayer: (nuevoPlayer: Entidad) => set(() => ({ player: nuevoPlayer })),
	mensajesConsola: [],
	// Devuelve el estado nuevo sin mutar el anterior: Zustand compara referencias para avisar a los suscriptores.
	agregarMensajeALaConsola: (nuevoMensaje: MensajeConsola) => set((state) => ({
		mensajesConsola: [nuevoMensaje, ...state.mensajesConsola],
	})),
	vistaActual: 'main screen' as NombreVista,

	centroPantalla: { tx: 0, ty: 0, cx: 0, cy: 0, cz: 0 } as PosicionLocal,
	setCentroPantalla: (nuevoCentro: PosicionLocal) => set(() => ({ centroPantalla: nuevoCentro })),

	hora: Tiempo.obtenerHora(),
	setHora: (nuevaHora: string) => set(() => ({ hora: nuevaHora })),
}));