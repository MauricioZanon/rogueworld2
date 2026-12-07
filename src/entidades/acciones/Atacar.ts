import Tile from '../../mapa/Tile';
import { useStore } from '../../store/store';
import { MensajeConsola } from '../../vistas/gamescreen/utils/MensajeConsola';
import Entidad from '../Entidad';
import Acciones from './Acciones';

export default (actor: Entidad, tileObjetivo: Tile): boolean => {

	const actorObjetivo: Entidad = tileObjetivo.actor;
	const dañoTotal = actor.statsComp.base.STR;
	actorObjetivo.statsComp.salud.actual -= dañoTotal;
	if (actorObjetivo.statsComp.salud.actual <= 0) {
		Acciones.morir(actorObjetivo);
		if (elJugadorSeEntera(actor, actorObjetivo, tileObjetivo)) {
			useStore.getState().agregarMensajeALaConsola(crearMensajeDeMuerte(actor, actorObjetivo));
		}
	}
	return true;

};

/** El jugador participa en el combate o ve el tile donde pasa. */
function elJugadorSeEntera(atacante: Entidad, objetivo: Entidad, tileObjetivo: Tile): boolean {
	const jugador = useStore.getState().player;
	if (!jugador) return false;
	return atacante === jugador || objetivo === jugador || !!jugador.visionComp?.tilesVisibles.has(tileObjetivo);
}

function crearMensajeDeMuerte(atacante: Entidad, objetivo: Entidad): MensajeConsola {
	const mensaje = new MensajeConsola();
	const nombreAtacante = atacante.nombreComp.nombre;
	const nombreObjetivo = objetivo.nombreComp.nombre;
	mensaje.agregar({ texto: nombreAtacante, estilos: { color: 'blue', fontWeight: 'bold' } },
		{ texto: ' ha matado al ', estilos: { color: 'white' } },
		{ texto: nombreObjetivo, estilos: { color: 'red', fontWeight: 'bold' } },
		{ texto: '!', estilos: { color: 'white' } });

	return mensaje;
}
