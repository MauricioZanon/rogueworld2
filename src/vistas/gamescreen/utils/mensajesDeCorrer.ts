import { TEXTOS_PARA_NO_CORRER } from '../../../entidades/correr';
import { useStore } from '../../../store/store';
import { Eventos } from '../../../utils/eventos/Eventos';
import { MensajeConsola } from './MensajeConsola';

/**
 * Publica en la consola que el jugador empieza o deja de correr (STMI-2 de `specs/archivo/49-stamina-encumbrance-y-velocidad.md`) y, si dejó solo,
 * por qué (`You stop running. You're out of breath.`). Devuelve la función que deja de escuchar (pensada para el `useEffect` de la pantalla
 * de juego).
 */
export function escucharCorrer(): () => void {
	return Eventos.suscribir('correr', ({ actor, corre, motivo }) => {
		const { player, agregarMensajeALaConsola } = useStore.getState();
		if (actor !== player) return;
		const texto = corre ? 'You start running.' : ['You stop running.', motivo && TEXTOS_PARA_NO_CORRER[motivo]].filter(Boolean).join(' ');
		agregarMensajeALaConsola(MensajeConsola.aviso(texto));
	});
}
