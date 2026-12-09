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
		avisarAlJugador(actor, `You finish ${ actividad.gerundio.toLowerCase() }.`);
	});
	const dejarDeEscucharInterrumpida = Eventos.suscribir('actividadInterrumpida', ({ actor, actividad, motivo, porElJugador }) => {
		avisarAlJugador(actor, porElJugador ? `You stop ${ actividad.gerundio.toLowerCase() }.` : `You stop ${ actividad.gerundio.toLowerCase() }: ${ motivo }.`);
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
