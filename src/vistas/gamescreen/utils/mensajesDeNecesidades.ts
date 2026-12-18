import { useStore } from '../../../store/store';
import { Eventos } from '../../../utils/eventos/Eventos';
import { MensajeConsola } from './MensajeConsola';

/**
 * Publica en la consola cuándo una necesidad del jugador cruza un umbral (NECI-2 de `specs/archivo/15-necesidades.md`): al
 * empeorar, el `aviso` del umbral (`You are getting hungry. Eat something soon.`); al volver a la normalidad, el
 * `alivio` (`You are no longer hungry.`). Bajar a un umbral menor no se avisa: lo dice el sidebar. Las de los demás
 * actores, no. Devuelve la función que deja de escuchar (para el `useEffect` de la pantalla de juego).
 */
export function escucharNecesidades(): () => void {
	return Eventos.suscribir('necesidad', ({ actor, necesidad, umbral, empeoro }) => {
		const { player, agregarMensajeALaConsola } = useStore.getState();
		if (actor !== player) return;
		if (empeoro && umbral) {
			agregarMensajeALaConsola(MensajeConsola.aviso(umbral.aviso));
		} else if (!umbral) {
			agregarMensajeALaConsola(MensajeConsola.aviso(necesidad.alivio));
		}
	});
}
