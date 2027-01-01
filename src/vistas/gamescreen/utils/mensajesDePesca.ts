import type Entidad from '../../../entidades/Entidad';
import { conArticulo } from '../../../entidades/herramientas';
import { nombreDe } from '../../../entidades/monturas';
import { NADA_PICA } from '../../../entidades/pesca';
import { comoSeLlama } from '../../../entidades/seguidores';
import { useStore } from '../../../store/store';
import { Eventos } from '../../../utils/eventos/Eventos';
import { resalteDeItem } from './coloresDeConsola';
import { MensajeConsola } from './MensajeConsola';

/**
 * Publica en la consola lo de la pesca y los botes (PEI-5 de `specs/archivo/67-pesca-y-botes.md`): `You catch a trout.`, `The fish trap holds 2 fish.`,
 * `The hole has frozen over.` y `You board the raft.` Devuelve la función que deja de escuchar (pensada para el `useEffect` de la pantalla de juego).
 */
export function escucharPesca(): () => void {
	const suscripciones = [
		Eventos.suscribir('pescar', ({ actor, pez, enElSuelo }) => {
			if (!esElJugador(actor)) return;
			const nombre = nombreDelPez(pez);
			const texto = `You catch ${ conArticulo(nombre) }.${ enElSuelo ? ' You can\'t carry it: it\'s on the ground.' : '' }`;
			publicar(MensajeConsola.resaltado(texto, [resalteDeItem(nombre)].filter((uno) => uno)));
		}),
		Eventos.suscribir('sinPeces', ({ actor }) => {
			if (esElJugador(actor)) publicar(MensajeConsola.aviso(NADA_PICA));
		}),
		Eventos.suscribir('nasaConPeces', ({ tile, cuantos }) => {
			publicar(MensajeConsola.aviso(`The ${ nombreDe(tile.feature) } holds ${ cuantos === 1 ? 'a' : cuantos } fish.`));
		}),
		Eventos.suscribir('hoyoCerrado', () => publicar(MensajeConsola.aviso('The hole has frozen over.'))),
		Eventos.suscribir('embarcar', ({ actor, tile, pasajero }) => {
			if (!esElJugador(actor)) return;
			const con = pasajero ? ` ${ comoSeLlama(pasajero) } comes with you.` : '';
			publicar(MensajeConsola.aviso(`You board the ${ nombreDe(tile.feature) }.${ con }`));
		}),
		Eventos.suscribir('desembarcar', ({ actor }) => {
			if (esElJugador(actor)) publicar(MensajeConsola.aviso('You step off the raft.'));
		}),
	];
	return () => suscripciones.forEach((dejarDeEscuchar) => dejarDeEscuchar());
}

/** El nombre de la pieza en el anzuelo: el `dead fish` todavía no está muerto. */
function nombreDelPez({ nombreComp }: Pick<Entidad, 'nombreComp'>): string {
	return nombreComp.nombre.replace(/^dead /, '');
}

function esElJugador(actor: Entidad): boolean {
	return actor === useStore.getState().player;
}

function publicar(mensaje: MensajeConsola): void {
	useStore.getState().agregarMensajeALaConsola(mensaje);
}
