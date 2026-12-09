import { Eventos } from '../../utils/eventos/Eventos';
import { Efectos } from '../efectos/Efectos';
import Entidad from '../Entidad';
import { quitarDelInventario } from '../inventario';
import type Item from '../Item';
import { Stats } from '../stats/stats';

/**
 * Por qué el actor no puede usar ahora el item (spec `specs/archivo/usar-items.md`, USOA-1), en una frase para el jugador, o
 * `undefined` si puede: el item tiene que tener `usoComp` y estar en su inventario, y hacerle algo. Uno que aplica
 * efectos siempre le hace algo (renueva la duración); uno que solo cura o quita efectos, no si tiene la vida llena y no
 * tiene ninguno de esos efectos (`No te haría nada: ya tienes toda la vida.`).
 */
export function motivoParaNoUsar(actor: Entidad, item: Item): string | undefined {
	const uso = item.usoComp;
	if (!uso) return 'It can\'t be used.';
	if (!actor.inventarioComp?.items.includes(item)) return 'You aren\'t carrying it.';
	if (uso.efectos?.length) return undefined;
	const quita = uso.quitaEfectos ?? [];
	if ((uso.curacion && vidaQueFalta(actor) > 0) || quita.some((id) => Efectos.tiene(actor, id))) return undefined;
	const motivos: string[] = [];
	if (uso.curacion) {
		motivos.push('you\'re already at full health');
	}
	if (quita.length) {
		motivos.push(`you aren't ${ quita.map((id) => Efectos.obtener(id).nombre).join(' or ') }`);
	}
	return `It wouldn't do anything: ${ motivos.join(' and ') }.`;
}

/**
 * El actor come, bebe o usa una unidad del item de su inventario (USOA-2): la gasta (el resto de la pila queda), cura
 * `curacion` sin pasar de la vida máxima, emite `usar`, y después quita los efectos de `quitaEfectos` que tenga y
 * aplica los de `efectos` (que avisan con sus propios eventos). Devuelve `false` (no consume el turno) si no puede
 * (`motivoParaNoUsar`). Cuesta un turno normal.
 */
export default (actor: Entidad, item: Item): boolean => {
	if (motivoParaNoUsar(actor, item)) return false;
	const uso = item.usoComp;
	const unidad = quitarDelInventario(actor, item, 1);
	let curado = 0;
	if (uso.curacion && actor.statsComp?.salud) {
		curado = Math.min(uso.curacion, vidaQueFalta(actor));
		actor.statsComp.salud.actual += curado;
	}
	Eventos.emitir('usar', { actor, item: unidad, verbo: uso.verbo, curado });
	(uso.quitaEfectos ?? []).forEach((id) => Efectos.quitar(actor, id));
	(uso.efectos ?? []).forEach((id) => Efectos.aplicar(actor, id));
	return true;
};

/** Cuánta vida le falta para la máxima (0 si no tiene salud o está llena). */
function vidaQueFalta(actor: Entidad): number {
	const salud = actor.statsComp?.salud;
	if (!salud) return 0;
	return Math.max(0, Stats.valor(actor, 'saludMaxima') - salud.actual);
}
