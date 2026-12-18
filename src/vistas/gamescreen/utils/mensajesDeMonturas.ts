import { nombreDe } from '../../../entidades/monturas';
import { useStore } from '../../../store/store';
import { Eventos } from '../../../utils/eventos/Eventos';
import { MensajeConsola } from './MensajeConsola';

/**
 * Publica en la consola lo que hace el jugador con su montura y su carro (MONI-5 de `specs/archivo/43-monturas-y-carros.md`): `You mount the
 * horse.`, `You dismount.`, `You buy a horse for 225 coins.`, `You hitch the wooden cart.`, `You unhitch the wooden cart.`.
 * Devuelve la función que deja de escuchar (pensada para el `useEffect` de la pantalla de juego).
 */
export function escucharMonturas(): () => void {
	const dejarDeEscuchar = [
		Eventos.suscribir('montura', ({ actor, montura, monta }) => {
			if (esElJugador(actor)) avisar(monta ? `You mount the ${ nombreDe(montura) }.` : 'You dismount.');
		}),
		Eventos.suscribir('monturaComprada', ({ actor, montura, precio }) => {
			if (esElJugador(actor)) avisar(`You buy a ${ nombreDe(montura) } for ${ precio } coins.`);
		}),
		Eventos.suscribir('carro', ({ actor, carro, enganchado }) => {
			if (esElJugador(actor)) avisar(`You ${ enganchado ? 'hitch' : 'unhitch' } the ${ nombreDe(carro) }.`);
		}),
	];
	return () => dejarDeEscuchar.forEach((dejar) => dejar());
}

function esElJugador(actor: unknown): boolean {
	return actor === useStore.getState().player;
}

function avisar(texto: string): void {
	useStore.getState().agregarMensajeALaConsola(MensajeConsola.aviso(texto));
}
