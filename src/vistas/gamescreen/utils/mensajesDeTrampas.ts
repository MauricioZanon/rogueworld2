import type Entidad from '../../../entidades/Entidad';
import { conArticulo } from '../../../entidades/herramientas';
import type Tile from '../../../mapa/Tile';
import { useStore } from '../../../store/store';
import { Eventos } from '../../../utils/eventos/Eventos';
import { resalteDeActor, resalteDeDaño } from './coloresDeConsola';
import { MensajeConsola } from './MensajeConsola';

/**
 * Publica en la consola lo que pasa con las trampas y con la tranca de una puerta (REFI-3 de `specs/archivo/56-refugio-y-base.md`): lo que hace el
 * jugador (`You bar the door.`, `You reset the snare.`), lo que cayó en sus lazos (`Your snare has caught a rabbit.`) y quién cae en un pozo a la
 * vista (`The zombie falls into the spiked pit!`). Devuelve la función que deja de escuchar (pensada para el `useEffect` de la pantalla de juego).
 */
export function escucharTrampas(): () => void {
	const suscripciones = [
		Eventos.suscribir('trabar', ({ actor }) => {
			if (esElJugador(actor)) publicar(MensajeConsola.aviso('You bar the door.'));
		}),
		Eventos.suscribir('rearmar', ({ actor }) => {
			if (esElJugador(actor)) publicar(MensajeConsola.aviso('You reset the snare.'));
		}),
		Eventos.suscribir('lazoAtrapo', ({ presa }) => {
			publicar(MensajeConsola.resaltado(`Your snare has caught ${ conArticulo(presa.nombreComp.nombre) }.`, [resalteDeActor(presa, null)].filter((uno) => uno)));
		}),
		Eventos.suscribir('caerEnTrampa', ({ actor, tile, trampa, daño }) => {
			const { player } = useStore.getState();
			const donde = `into the ${ trampa.nombreComp.nombre }`;
			if (esElJugador(actor)) {
				publicar(MensajeConsola.resaltado(`You fall ${ donde }: ${ daño } damage.`, [resalteDeDaño(daño, false, true)].filter((uno) => uno)));
			} else if (loVe(tile)) {
				publicar(MensajeConsola.resaltado(`The ${ actor.nombreComp?.nombre ?? actor.id } falls ${ donde }!`, [resalteDeActor(actor, player)].filter((uno) => uno)));
			}
		}),
	];
	return () => suscripciones.forEach((dejarDeEscuchar) => dejarDeEscuchar());
}

function esElJugador(actor: Entidad): boolean {
	return actor === useStore.getState().player;
}

function loVe(tile: Tile): boolean {
	return !!useStore.getState().player?.visionComp?.tilesVisibles?.has(tile);
}

function publicar(mensaje: MensajeConsola): void {
	useStore.getState().agregarMensajeALaConsola(mensaje);
}
