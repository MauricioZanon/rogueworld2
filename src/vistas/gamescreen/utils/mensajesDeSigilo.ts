import Entidad from '../../../entidades/Entidad';
import Mapa from '../../../mapa/Mapa';
import { useStore } from '../../../store/store';
import { Eventos } from '../../../utils/eventos/Eventos';
import { resalteDeActor } from './coloresDeConsola';
import { MensajeConsola } from './MensajeConsola';

/**
 * Publica en la consola lo que pasa con el sigilo del jugador (SIGI-6 de `specs/archivo/39-sigilo.md`): que empieza o deja de andar sigiloso
 * y, de los NPC que ve, que uno sospecha (`The goblin looks around suspiciously.`) o que lo descubre (`The goblin notices
 * you!`). El golpe a traición lo cuenta `mensajesDeCombate`.
 * Devuelve la función que deja de escuchar (pensada para el `useEffect` de la pantalla de juego).
 */
export function escucharSigilo(): () => void {
	const dejarDeEscuchar = [
		Eventos.suscribir('sigilo', ({ actor, sigiloso }) => {
			if (actor === useStore.getState().player) avisar(sigiloso ? 'You start sneaking.' : 'You stop sneaking.');
		}),
		Eventos.suscribir('sospecha', ({ npc }) => {
			if (loVe(npc)) avisar(`The ${ npc.nombreComp.nombre } looks around suspiciously.`, npc);
		}),
		Eventos.suscribir('descubierto', ({ npc }) => {
			if (loVe(npc)) avisar(`The ${ npc.nombreComp.nombre } notices you!`, npc);
		}),
	];
	return () => dejarDeEscuchar.forEach((dejar) => dejar());
}

/** Con el nombre del NPC en el color de su actitud (COLC-3 de `specs/archivo/mejoras-de-interfaz.md`). */
function avisar(texto: string, npc?: Entidad): void {
	const { player, agregarMensajeALaConsola } = useStore.getState();
	agregarMensajeALaConsola(MensajeConsola.resaltado(texto, [resalteDeActor(npc, player)]));
}

/** El jugador ve el tile del NPC. */
function loVe(npc: Entidad): boolean {
	const jugador = useStore.getState().player;
	return !!npc.posicion && !!jugador?.visionComp?.tilesVisibles?.has(Mapa.obtenerTile(npc.posicion));
}
