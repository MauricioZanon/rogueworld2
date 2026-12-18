import { Eventos } from '../../utils/eventos/Eventos';
import Entidad from '../Entidad';
import { costoDeEquipar } from '../equipo';
import Item from '../Item';
import { encenderLuz, motivoParaNoEncender } from '../luces';

/**
 * Enciende una luz que lleva el actor (spec `specs/archivo/16-luz-y-fuego.md`, ANT-2): del inventario (se la pone en la mano
 * secundaria, con el costo de equiparla) o la que tiene puesta (un turno). Un farol vacío se recarga en la misma acción
 * si lleva aceite. Devuelve `false` (no consume el turno) si no puede (`motivoParaNoEncender`). Avisa por `Eventos`
 * (`encender`).
 */
export default (actor: Entidad, item: Item): boolean => {
	if (motivoParaNoEncender(actor, item)) {
		return false;
	}
	const estabaPuesta = !actor.inventarioComp.items.includes(item);
	const { quitados, recargada } = encenderLuz(actor, item);
	if (actor.aiComp && !estabaPuesta) {
		actor.aiComp.multiplicadorDeCosto = costoDeEquipar(item, quitados);
	}
	Eventos.emitir('encender', { actor, item, quitados, recargada });
	return true;
};
