import { useStore } from '../../../store/store';
import { Eventos } from '../../../utils/eventos/Eventos';
import { MensajeConsola } from './MensajeConsola';

/**
 * Publica en la consola por qué el jugador dejó de seguir el camino del clic ("Te detienes: ves un goblin.").
 * Devuelve la función que deja de escuchar (pensada para el `useEffect` de la pantalla de juego).
 */
export function escucharCamino(): () => void {
	return Eventos.suscribir('caminoInterrumpido', ({ actor, enemigo }) => {
		const { player, agregarMensajeALaConsola } = useStore.getState();
		if (actor !== player) return;
		const motivo = enemigo ? `you see a ${ enemigo.nombreComp.nombre }` : 'you were hurt';
		agregarMensajeALaConsola(MensajeConsola.aviso(`You stop: ${ motivo }.`));
	});
}
