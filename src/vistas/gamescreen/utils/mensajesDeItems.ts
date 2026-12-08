import Entidad from '../../../entidades/Entidad';
import { useStore } from '../../../store/store';
import { Eventos } from '../../../utils/eventos/Eventos';
import { MensajeConsola } from './MensajeConsola';

/**
 * Publica en la consola los items que recoge y suelta el jugador (los de los demás actores no).
 * Devuelve la función que deja de escuchar (pensada para el `useEffect` de la pantalla de juego).
 */
export function escucharItems(): () => void {
	const dejarDeEscucharRecoger = Eventos.suscribir('recoger', ({ actor, item }) => {
		avisarSiEsElJugador(actor, `Recoges: ${ item.nombreComp.nombre }.`);
	});
	const dejarDeEscucharSoltar = Eventos.suscribir('soltar', ({ actor, item }) => {
		avisarSiEsElJugador(actor, `Sueltas: ${ item.nombreComp.nombre }.`);
	});
	return () => {
		dejarDeEscucharRecoger();
		dejarDeEscucharSoltar();
	};
}

function avisarSiEsElJugador(actor: Entidad, texto: string): void {
	const { player, agregarMensajeALaConsola } = useStore.getState();
	if (actor === player) {
		agregarMensajeALaConsola(MensajeConsola.aviso(texto));
	}
}
