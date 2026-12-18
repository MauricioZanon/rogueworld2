import EntidadFactory from '../../entidades/EntidadFactory';
import { DEFINICION_DEL_PERSONAJE, EleccionDePersonaje, motivoContraLaCreacion } from '../../entidades/creacion/creacion';
import { crearMundoInicial } from '../../mapa/builder/WorldBuilder';
import { useStore } from '../../store/store';
import { Consejos } from '../../vistas/gamescreen/utils/consejos';
import { restaurarPartida } from './guardado';
import { ModoDePartida, obtenerModo, usarModo } from './modo';
import { reiniciarEstadoDePartida } from './reiniciarPartida';

/** La raza del jugador de una partida nueva si no se eligió otra (RAC-2 de `specs/archivo/26-razas.md`): un hot reload, los tests. */
export const RAZA_POR_DEFECTO = 'human';

/**
 * Descarta todo el estado de la partida anterior (singletons y consola) y arma una nueva en ese modo:
 * un jugador nuevo con lo elegido al crearlo (la raza, por defecto `RAZA_POR_DEFECTO`, el trasfondo, los atributos, los traits y
 * el nombre), el mundo inicial y su FOV. No la guarda (ver `Partida.empezarNueva`). Con una elección inválida (CRC-5 de
 * `specs/archivo/28-creacion-de-personaje.md`), lanza `Personaje inválido: <motivo>` sin tocar la partida en curso.
 */
export function comenzarNuevaPartida(modo: ModoDePartida = 'normal', personaje: EleccionDePersonaje = {}): void {
	const eleccion = { ...personaje, raza: personaje.raza ?? RAZA_POR_DEFECTO, nombre: personaje.nombre?.trim() };
	const motivo = motivoContraLaCreacion(eleccion);
	if (motivo) {
		throw new Error(`Personaje inválido: ${ motivo }`);
	}
	const { raza, traits, atributos, trasfondo, nombre } = eleccion;
	reiniciarEstadoDePartida();
	usarModo(modo);
	reiniciarVista(modo);
	// El jugador se crea después de reiniciar el EventManager: crearEntidad lo agrega a la cola.
	const jugador = EntidadFactory.crearEntidad(DEFINICION_DEL_PERSONAJE, { raza, traits, atributos, trasfondo, nombre });
	useStore.getState().usarComoPlayer(jugador);
	// Ubica al jugador y calcula su FOV.
	crearMundoInicial(jugador);
	// La bienvenida de los consejos de primera vez (CONS-2 de `specs/archivo/25-ayuda-en-el-juego.md`): sale en el primer turno.
	Consejos.empezarPartidaNueva();
}

/**
 * Reemplaza la partida en curso por una guardada (los datos de `capturarPartida`, ya leídos del texto) y deja la vista
 * como al empezar una. Si los datos no sirven, lanza el error de `restaurarPartida` y no queda ninguna partida en curso
 * (el store queda sin jugador).
 */
export function cargarPartida(datos: unknown): void {
	let jugador;
	try {
		jugador = restaurarPartida(datos);
	} catch (error) {
		useStore.getState().usarComoPlayer(null);
		throw error;
	}
	reiniciarVista(obtenerModo());
	Consejos.reiniciar();
	useStore.getState().usarComoPlayer(jugador);
}

/** La vista de una partida que empieza: sin mensajes, sin modos ni ventanas abiertas. */
function reiniciarVista(modo: ModoDePartida): void {
	const estado = useStore.getState();
	estado.vaciarConsola();
	estado.setMirada(null);
	estado.setApuntado(null);
	estado.setConstruccion(null);
	// Lo del menú de debug que es de la vista (DBG-7 de `specs/archivo/menu-de-debug.md`).
	estado.setCursorDebug(null);
	estado.setVerTodo(false);
	estado.setAccionPendiente(null);
	estado.setVentana(null);
	estado.setTooltip(null);
	estado.setPartidaTerminada(false);
	estado.setModoDePartida(modo);
}
