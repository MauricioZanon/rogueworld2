import { useStore } from '../../../store/store';
import { Eventos } from '../../../utils/eventos/Eventos';
import { MensajeConsola } from './MensajeConsola';

/**
 * Publica en la consola cuándo empieza y cuándo termina un efecto del jugador (`Te afecta: envenenado.`). Los de los
 * demás actores no se avisan. Devuelve la función que deja de escuchar (para el `useEffect` de la pantalla de juego).
 */
export function escucharEfectos(): () => void {
	const esElJugador = (actor: unknown): boolean => actor === useStore.getState().player;
	const desuscribir = [
		Eventos.suscribir('efectoAplicado', ({ actor, efecto }) => {
			if (esElJugador(actor)) {
				useStore.getState().agregarMensajeALaConsola(MensajeConsola.aviso(`You are affected by: ${ efecto.nombre }.`));
			}
		}),
		Eventos.suscribir('efectoTerminado', ({ actor, efecto }) => {
			if (esElJugador(actor)) {
				useStore.getState().agregarMensajeALaConsola(MensajeConsola.aviso(`You are no longer affected by: ${ efecto.nombre }.`));
			}
		}),
	];
	return () => desuscribir.forEach((dejar) => dejar());
}
