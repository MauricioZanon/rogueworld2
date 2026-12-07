import Entidad from '../../../entidades/Entidad';
import Tile from '../../../mapa/Tile';
import { useStore } from '../../../store/store';
import { Eventos } from '../../../utils/eventos/Eventos';
import { MensajeConsola } from './MensajeConsola';

/**
 * Publica en la consola las muertes de las que el jugador se entera.
 * Devuelve la función que deja de escuchar (pensada para el `useEffect` de la pantalla de juego).
 */
export function escucharCombate(): () => void {
	return Eventos.suscribir('muerte', ({ atacante, objetivo, tile }) => {
		if (elJugadorSeEntera(atacante, objetivo, tile)) {
			useStore.getState().agregarMensajeALaConsola(crearMensajeDeMuerte(atacante, objetivo));
		}
	});
}

/** El jugador participa en el combate o ve el tile donde pasa. */
function elJugadorSeEntera(atacante: Entidad, objetivo: Entidad, tile: Tile): boolean {
	const jugador = useStore.getState().player;
	if (!jugador) return false;
	return atacante === jugador || objetivo === jugador || !!jugador.visionComp?.tilesVisibles.has(tile);
}

function crearMensajeDeMuerte(atacante: Entidad, objetivo: Entidad): MensajeConsola {
	const mensaje = new MensajeConsola();
	mensaje.agregar(
		{ texto: atacante.nombreComp.nombre, estilos: { color: 'blue', fontWeight: 'bold' } },
		{ texto: ' ha matado al ', estilos: { color: 'white' } },
		{ texto: objetivo.nombreComp.nombre, estilos: { color: 'red', fontWeight: 'bold' } },
		{ texto: '!', estilos: { color: 'white' } });
	return mensaje;
}
