import { VerboDeUso } from '../../../datos/esquemas/componentes';
import Entidad from '../../../entidades/Entidad';
import { useStore } from '../../../store/store';
import { Eventos } from '../../../utils/eventos/Eventos';
import { MensajeConsola } from './MensajeConsola';

/** El verbo de cada uso en segunda persona, para la consola (`Comes: bread.`). */
const VERBOS_EN_SEGUNDA_PERSONA: Record<VerboDeUso, string> = { comer: 'Comes', beber: 'Bebes', usar: 'Usas' };

/**
 * Publica en la consola los items que recoge y suelta el jugador, con la cantidad que movió, lo que se pone y se quita
 * (EQI-5) y lo que come, bebe o usa, con la vida que recupera, redondeada (USOI-5); lo de los demás actores, no.
 * Devuelve la función que deja de escuchar (pensada para el `useEffect` de la pantalla de juego).
 */
export function escucharItems(): () => void {
	const dejarDeEscucharRecoger = Eventos.suscribir('recoger', ({ actor, item, cantidad }) => {
		avisarSiEsElJugador(actor, `Recoges: ${ item.nombreConCantidad(cantidad) }.`);
	});
	const dejarDeEscucharSoltar = Eventos.suscribir('soltar', ({ actor, item, cantidad }) => {
		avisarSiEsElJugador(actor, `Sueltas: ${ item.nombreConCantidad(cantidad) }.`);
	});
	const dejarDeEscucharEquipar = Eventos.suscribir('equipar', ({ actor, item, quitados }) => {
		const nombres = quitados.map((quitado) => quitado.nombreComp.nombre).join(', ');
		avisarSiEsElJugador(actor, `Te equipas: ${ item.nombreComp.nombre }${ nombres ? ` (te quitas: ${ nombres })` : '' }.`);
	});
	const dejarDeEscucharDesequipar = Eventos.suscribir('desequipar', ({ actor, item }) => {
		avisarSiEsElJugador(actor, `Te quitas: ${ item.nombreComp.nombre }.`);
	});
	const dejarDeEscucharUsar = Eventos.suscribir('usar', ({ actor, item, verbo, curado }) => {
		const vida = Math.round(curado);
		const recupera = vida > 0 ? ` Recuperas ${ vida } de vida.` : '';
		avisarSiEsElJugador(actor, `${ VERBOS_EN_SEGUNDA_PERSONA[verbo] }: ${ item.nombreConCantidad(1) }.${ recupera }`);
	});
	return () => {
		dejarDeEscucharUsar();
		dejarDeEscucharRecoger();
		dejarDeEscucharSoltar();
		dejarDeEscucharEquipar();
		dejarDeEscucharDesequipar();
	};
}

function avisarSiEsElJugador(actor: Entidad, texto: string): void {
	const { player, agregarMensajeALaConsola } = useStore.getState();
	if (actor === player) {
		agregarMensajeALaConsola(MensajeConsola.aviso(texto));
	}
}
