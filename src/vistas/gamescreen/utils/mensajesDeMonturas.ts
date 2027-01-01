import { nombreDe } from '../../../entidades/monturas';
import { useStore } from '../../../store/store';
import { Eventos } from '../../../utils/eventos/Eventos';
import { MensajeConsola } from './MensajeConsola';

/**
 * Publica en la consola lo que hace el jugador con su montura y su carro (MONI-5 de `specs/archivo/43-monturas-y-carros.md`): `You mount the
 * horse.`, `You dismount.`, `You buy a horse for 225 coins.`, `You hitch the wooden cart.`, `You unhitch the wooden cart.`.
 * También los tratos con el posadero y el hechicero (`specs/archivo/62-locaciones-por-nivel.md`): `You pay 5 coins. A bed is yours for the night.`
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
		Eventos.suscribir('camaAlquilada', ({ actor, precio }) => {
			if (esElJugador(actor)) avisar(`You pay ${ precio } coins. A bed is yours for the night.`);
		}),
		Eventos.suscribir('selloAbierto', ({ actor, dueño }) => {
			if (esElJugador(actor)) avisar(`The ${ nombreDe(dueño) } whispers a word, and the seal fades.`);
		}),
		Eventos.suscribir('carro', ({ actor, carro, enganchado }) => {
			if (!esElJugador(actor)) return;
			// Un bote no se engancha: se arrastra (BOT-6 de `specs/archivo/67-pesca-y-botes.md`).
			const [engancha, suelta] = carro.bote ? ['start dragging', 'let go of'] : ['hitch', 'unhitch'];
			avisar(`You ${ enganchado ? engancha : suelta } the ${ nombreDe(carro) }.`);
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
