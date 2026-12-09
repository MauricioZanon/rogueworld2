import { useStore } from '../../../store/store';
import { Eventos } from '../../../utils/eventos/Eventos';
import { MensajeConsola } from './MensajeConsola';

/**
 * Publica en la consola cuándo sube una skill del jugador (`Tu habilidad en armas cortas sube a 2.`, SKI-3). Las de los
 * demás actores no se avisan. Devuelve la función que deja de escuchar (para el `useEffect` de la pantalla de juego).
 */
export function escucharSkills(): () => void {
	return Eventos.suscribir('skillSubio', ({ actor, skill, nivel }) => {
		if (actor !== useStore.getState().player) return;
		useStore.getState().agregarMensajeALaConsola(MensajeConsola.aviso(`Tu habilidad en ${ skill.nombre } sube a ${ nivel }.`));
	});
}
