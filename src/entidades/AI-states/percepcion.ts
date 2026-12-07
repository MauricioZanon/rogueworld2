import { EventManager } from '../../utils/event-manager/eventManager';
import { puedeVer } from '../../utils/FOV/FOV';
import Acciones from '../acciones/Acciones';
import { Estado } from '../componentes/AIComp';
import Entidad from '../Entidad';

/**
 * El jugador, si la entidad lo ve (ver `puedeVer`); si no, `null`. Mientras no haya facciones, los NPC solo
 * persiguen al jugador: no se pelean entre ellos.
 */
export function jugadorALaVista(entidad: Entidad): Entidad | null {
	const jugador = EventManager.obtenerJugador();
	return jugador && jugador !== entidad && puedeVer(entidad, jugador) ? jugador : null;
}

/**
 * Pasa la entidad al estado `nuevo` y actúa con él en este mismo turno: un goblin que ve al jugador ya da el primer
 * paso hacia él. Si el estado nuevo es el mismo objeto que el actual (por ejemplo, un estado inexistente que usa el
 * de `idle`, ver `AIComp`), espera en lugar de volver a llamarlo.
 */
export function cambiarEstado(entidad: Entidad, nuevo: Estado): boolean {
	const ia = entidad.aiComp;
	const anterior = ia.estados[ia.estadoActual];
	ia.estadoActual = nuevo;
	const estado = ia.estados[nuevo];
	return estado === anterior ? Acciones.esperar(entidad) : estado.actuar(entidad);
}
