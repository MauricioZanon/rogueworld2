import type Entidad from '../../../entidades/Entidad';
import { quedoAtras } from '../../../entidades/rezagados';
import { useStore } from '../../../store/store';
import { Eventos } from '../../../utils/eventos/Eventos';
import { MensajeConsola } from './MensajeConsola';

/**
 * Publica en la consola por qué el jugador dejó de seguir el camino del clic ("Te detienes: ves un goblin.").
 * Devuelve la función que deja de escuchar (pensada para el `useEffect` de la pantalla de juego).
 */
export function escucharCamino(): () => void {
	return Eventos.suscribir('caminoInterrumpido', ({ actor, enemigo, fuego, rezagado }) => {
		const { player, agregarMensajeALaConsola } = useStore.getState();
		if (actor !== player) return;
		agregarMensajeALaConsola(MensajeConsola.aviso(`You stop: ${ rezagado ? quedoAtras(rezagado) : motivoDeLaParada(enemigo, fuego) }.`));
	});
}

function motivoDeLaParada(enemigo: Entidad | undefined, fuego: boolean | undefined): string {
	if (fuego) return 'there\'s fire ahead';
	if (enemigo) return `you see a ${ enemigo.nombreComp.nombre }`;
	return 'you were hurt';
}
