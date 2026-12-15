import { useStore } from '../../../store/store';
import { Eventos } from '../../../utils/eventos/Eventos';
import { COLORES_CONSOLA, MensajeConsola } from './MensajeConsola';

/**
 * Publica en la consola cuándo sube una skill del jugador (`Your short blades skill rises to 2.`, SKI-3), en el color de lo
 * bueno (COLC-3 de `specs/archivo/mejoras-de-interfaz.md`). Las de los
 * demás actores no se avisan. Devuelve la función que deja de escuchar (para el `useEffect` de la pantalla de juego).
 */
export function escucharSkills(): () => void {
	return Eventos.suscribir('skillSubio', ({ actor, skill, nivel }) => {
		if (actor !== useStore.getState().player) return;
		useStore.getState().agregarMensajeALaConsola(MensajeConsola.resaltado(`Your ${ skill.nombre } skill rises to ${ nivel }.`, [], { color: COLORES_CONSOLA.bueno }));
	});
}
