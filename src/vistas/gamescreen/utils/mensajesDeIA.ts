import Entidad from '../../../entidades/Entidad';
import Mapa from '../../../mapa/Mapa';
import { distanciaEntre } from '../../../mapa/Posicion';
import { useStore } from '../../../store/store';
import { Eventos } from '../../../utils/eventos/Eventos';
import { resalteDeActor } from './coloresDeConsola';
import { MensajeConsola } from './MensajeConsola';

/**
 * Publica en la consola lo que hacen los monstruos y el jugador tiene que saber (IAI-2 de `specs/archivo/14-ia-ampliada.md`): que uno
 * huye (`The goblin flees!`) y que uno grita para avisar a sus aliados (`The goblin shouts for help!`), si el jugador lo
 * ve. Un grito que no ve, lo oye si está a la distancia del aviso (`You hear a shout.`).
 * Devuelve la función que deja de escuchar (pensada para el `useEffect` de la pantalla de juego).
 */
export function escucharIA(): () => void {
	const dejarDeEscucharHuidas = Eventos.suscribir('huida', ({ actor }) => {
		if (loVe(actor)) avisar(`The ${ actor.nombreComp.nombre } flees!`, actor);
	});
	const dejarDeEscucharAvisos = Eventos.suscribir('aviso', ({ actor }) => {
		if (loVe(actor)) {
			avisar(`The ${ actor.nombreComp.nombre } shouts for help!`, actor);
		} else if (loOye(actor)) {
			avisar('You hear a shout.');
		}
	});
	return () => {
		dejarDeEscucharHuidas();
		dejarDeEscucharAvisos();
	};
}

/** Con el nombre del actor en el color de su actitud (COLC-3 de `specs/archivo/mejoras-de-interfaz.md`). */
function avisar(texto: string, actor?: Entidad): void {
	const { player, agregarMensajeALaConsola } = useStore.getState();
	agregarMensajeALaConsola(MensajeConsola.resaltado(texto, [resalteDeActor(actor, player)]));
}

/** El jugador ve el tile del actor. */
function loVe(actor: Entidad): boolean {
	const jugador = useStore.getState().player;
	return !!actor.posicion && !!jugador?.visionComp?.tilesVisibles?.has(Mapa.obtenerTile(actor.posicion));
}

/** El jugador está, en su nivel, a la distancia del aviso del actor o menos. */
function loOye(actor: Entidad): boolean {
	const jugador = useStore.getState().player;
	const radio = actor.aiComp?.radioDeAviso;
	if (!radio || !jugador?.posicion || !actor.posicion) return false;
	return distanciaEntre(jugador.posicion, actor.posicion) <= radio;
}
