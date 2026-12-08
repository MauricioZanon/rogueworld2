import Tile from '../../mapa/Tile';
import { Eventos } from '../../utils/eventos/Eventos';
import Entidad from '../Entidad';
import { Stats } from '../stats/stats';
import Acciones from './Acciones';

/**
 * El actor golpea al actor del tile objetivo. Avisa por `Eventos` del daño y, si lo mata, de la muerte:
 * la lógica no sabe quién muestra los mensajes (ver `vistas/gamescreen/utils/mensajesDeCombate.ts`).
 */
export default (actor: Entidad, tileObjetivo: Tile): boolean => {
	const actorObjetivo: Entidad = tileObjetivo.actor;
	const dañoTotal = Stats.valor(actor, 'STR');
	actorObjetivo.statsComp.salud.actual -= dañoTotal;
	Eventos.emitir('daño', { atacante: actor, objetivo: actorObjetivo, tile: tileObjetivo, cantidad: dañoTotal });
	if (actorObjetivo.statsComp.salud.actual <= 0) {
		Acciones.morir(actorObjetivo);
		Eventos.emitir('muerte', { atacante: actor, objetivo: actorObjetivo, tile: tileObjetivo });
	}
	return true;
};
