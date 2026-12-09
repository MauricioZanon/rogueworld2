import { Peligrosidad, peligrosidad } from '../../../entidades/combate';
import { VisionComp } from '../../../entidades/componentes/VisionComp';
import Entidad from '../../../entidades/Entidad';
import Item from '../../../entidades/Item';
import { Stats } from '../../../entidades/stats/stats';
import Mapa from '../../../mapa/Mapa';
import { PosicionLocal } from '../../../mapa/Posicion';
import Tile from '../../../mapa/Tile';
import { loQueLleva } from './describirEquipo';
import { queSeVe } from './queSeVe';

/**
 * Lo que el jugador sabe de un tile (el modo mirar), una línea por cosa: el actor, los items (los de arriba primero,
 * hasta MAX_ITEMS_DESCRITOS), la feature y el terreno.
 * Usa lo mismo que el dibujado (`queSeVe`): de un tile que no ve, solo describe lo que recuerda, y de uno que
 * nunca vio, nada. El `jugador`, si está en el tile, se describe como "Tú"; otro actor, con lo que lleva puesto y qué
 * tan peligroso parece para él (si se pasa el jugador).
 */
export function describirTile(tile: Tile, vision: VisionComp, jugador?: Entidad): string[] {
	const vista = queSeVe(tile, vision);
	if (vista.tipo === 'desconocido') {
		return ['No sabes qué hay ahí.'];
	}
	if (vista.tipo === 'recordado') {
		// La memoria guarda solo el símbolo: lo que haya ahora (un actor, un piso excavado) no se ve.
		return ['No lo ves desde aquí.', `Lo recuerdas así: ${ vista.simbolo }`];
	}
	const lineas: string[] = [];
	if (tile.actor) {
		lineas.push(tile.actor === jugador ? 'Tú' : describirActor(tile.actor));
		const lleva = tile.actor === jugador ? null : loQueLleva(tile.actor);
		if (lleva) {
			lineas.push(lleva);
		}
		if (jugador && tile.actor !== jugador && tile.actor.statsComp?.salud && jugador.statsComp?.salud) {
			lineas.push(TEXTOS_DE_PELIGROSIDAD[peligrosidad(tile.actor, jugador)]);
		}
	}
	lineas.push(...describirItems(tile.items));
	if (tile.feature) {
		lineas.push(nombre(tile.feature));
	}
	if (tile.terreno) {
		lineas.push(nombre(tile.terreno));
	}
	return lineas;
}

/** `describirTile` con lo que ve y recuerda el jugador, para el tile en esa posición. */
export function describirParaElJugador(posicion: PosicionLocal, jugador: Entidad): string[] {
	return describirTile(Mapa.obtenerTile(posicion), jugador.visionComp ?? { rango: 0 }, jugador);
}

const TEXTOS_DE_PELIGROSIDAD: Record<Peligrosidad, string> = {
	inofensivo: 'Parece inofensivo',
	masDebil: 'Parece más débil que tú',
	parejo: 'Parece tan fuerte como tú',
	masFuerte: 'Parece más fuerte que tú',
	mortal: 'Parece mortal',
};

/** Más items que estos en un tile se resumen en una línea con cuántos más hay. */
const MAX_ITEMS_DESCRITOS = 3;

/** Los items de arriba hacia abajo, hasta MAX_ITEMS_DESCRITOS. */
function describirItems(items: readonly Item[]): string[] {
	const deArriba = [...items].reverse();
	const lineas = deArriba.slice(0, MAX_ITEMS_DESCRITOS).map((item) => capitalizar(item.nombreConCantidad()));
	const resto = deArriba.length - MAX_ITEMS_DESCRITOS;
	if (resto > 0) {
		lineas.push(`Y ${ resto } ${ resto === 1 ? 'cosa' : 'cosas' } más`);
	}
	return lineas;
}

function describirActor(actor: Entidad): string {
	const estado = estadoDeSalud(actor);
	return estado ? `${ nombre(actor) } (${ estado })` : nombre(actor);
}

/** Sin estado si está ileso; `herido` mientras le quede más de la mitad de la salud y `malherido` después. */
function estadoDeSalud(actor: Entidad): string | null {
	const salud = actor.statsComp?.salud;
	if (!salud) return null;
	const maxima = Stats.valor(actor, 'saludMaxima');
	if (salud.actual >= maxima) return null;
	return salud.actual > maxima / 2 ? 'herido' : 'malherido';
}

function nombre(entidad: Entidad): string {
	return capitalizar(entidad.nombreComp?.nombre ?? entidad.id);
}

function capitalizar(texto: string): string {
	return texto.charAt(0).toUpperCase() + texto.slice(1);
}
