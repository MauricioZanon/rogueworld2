import { Actividades } from '../../../entidades/actividades/Actividades';
import { useStore } from '../../../store/store';
import { Eventos } from '../../../utils/eventos/Eventos';
import { MensajeConsola } from './MensajeConsola';

/**
 * Publica en la consola cuándo el jugador termina una actividad y por qué la deja (ACTI-6): `Terminas de descansar.`,
 * `Dejas de descansar: ves un goblin.` o, si la detuvo él, `Dejas de descansar.` Las de los demás actores, no.
 * Devuelve la función que deja de escuchar (pensada para el `useEffect` de la pantalla de juego).
 */
export function escucharActividades(): () => void {
	const dejarDeEscucharTerminada = Eventos.suscribir('actividadTerminada', ({ actor, actividad }) => {
		// Comer y beber ya avisan con el mensaje de `usar` (NECI-5 de `specs/archivo/15-necesidades.md`).
		if (!actividad.silenciosaAlTerminar) avisarAlJugador(actor, `You finish ${ actividad.gerundio.toLowerCase() }.`);
	});
	const dejarDeEscucharInterrumpida = Eventos.suscribir('actividadInterrumpida', ({ actor, actividad, motivo, porElJugador }) => {
		// La pausada sigue en el actor: su nombre puede ser el de lo que hacía (`Chopping down the tree`).
		const gerundio = (actor.actividad ? Actividades.nombres(actor.actividad).gerundio : actividad.gerundio).toLowerCase();
		avisarAlJugador(actor, porElJugador ? `You stop ${ gerundio }.` : `You stop ${ gerundio }: ${ motivo }.`);
	});
	return () => {
		dejarDeEscucharTerminada();
		dejarDeEscucharInterrumpida();
	};
}

function avisarAlJugador(actor: unknown, texto: string): void {
	const { player, agregarMensajeALaConsola } = useStore.getState();
	if (actor === player) agregarMensajeALaConsola(MensajeConsola.aviso(texto));
}
