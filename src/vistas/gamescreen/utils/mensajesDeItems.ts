import Entidad from '../../../entidades/Entidad';
import { useStore } from '../../../store/store';
import { Eventos } from '../../../utils/eventos/Eventos';
import { MensajeConsola } from './MensajeConsola';

/**
 * Publica en la consola los items que recoge y suelta el jugador, con la cantidad que movió (los de los demás actores no).
 * Devuelve la función que deja de escuchar (pensada para el `useEffect` de la pantalla de juego).
 */
export function escucharItems(): () => void {
	const dejarDeEscucharRecoger = Eventos.suscribir('recoger', ({ actor, item, cantidad }) => {
		avisarSiEsElJugador(actor, `Recoges: ${ item.nombreConCantidad(cantidad) }.`);
	});
	const dejarDeEscucharSoltar = Eventos.suscribir('soltar', ({ actor, item, cantidad }) => {
		avisarSiEsElJugador(actor, `Sueltas: ${ item.nombreConCantidad(cantidad) }.`);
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
