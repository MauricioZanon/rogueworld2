import Actor from '../../entidades/Actor';
import EntidadFactory from '../../entidades/EntidadFactory';
import { agregarAlInventario } from '../../entidades/inventario';
import { IdEntidad } from '../../types/types';
import RNG from '../../utils/RNG/RNG';
import { obtenerGlobal } from '../Posicion';
import Tile from '../Tile';
import { botin } from './botin';

/**
 * Le da al actor lo de su `botin`, si tiene (BTN-4 de `specs/archivo/57-niveles-del-mundo.md`), y, si es un jefe, lo asegurado (CRJ-1 de
 * `specs/archivo/61-criaturas.md`), del nivel de su locación.
 */
export function darBotin(actor: Actor, nivel: number): Actor {
	const definicion = EntidadFactory.obtenerDefinicion(actor.idDefinicion as IdEntidad);
	[definicion.botin, definicion.jefe?.botin].forEach((suyo) => {
		if (!suyo) return;
		botin(suyo.tabla, nivel, suyo.cuantos).forEach(({ id, cantidad }) => agregarAlInventario(actor, EntidadFactory.crearItem(id, cantidad)));
	});
	return actor;
}

/** Un habitante de una locación de ese nivel, con su botín. Crearlo recién cuando tiene tile: `crearEntidad` lo agrega a la cola. */
export function crearHabitante(id: IdEntidad, nivel: number): Actor {
	return darBotin(EntidadFactory.crearEntidad(id), nivel);
}

/**
 * Pone un grupo en los tiles de `libres`, que saca de la lista: el primero en uno al azar (con el `RNG`) y los demás en los más cercanos
 * a él. Si no alcanzan los tiles, los que sobran no aparecen.
 */
export function ponerGrupo(ids: readonly IdEntidad[], libres: Tile[], nivel: number): Actor[] {
	if (!ids.length || !libres.length) return [];
	const [primero] = libres.splice(RNG.getRandomHasta(libres.length), 1);
	const centro = obtenerGlobal(primero.posicion);
	const distancia = (tile: Tile): number => {
		const { x, y } = obtenerGlobal(tile.posicion);
		return Math.max(Math.abs(x - centro.x), Math.abs(y - centro.y));
	};
	const lugares = [primero];
	while (lugares.length < ids.length && libres.length) {
		const cercano = libres.reduce((mejor, tile) => (distancia(tile) < distancia(mejor) ? tile : mejor));
		libres.splice(libres.indexOf(cercano), 1);
		lugares.push(cercano);
	}
	return lugares.map((tile, i) => {
		const actor = crearHabitante(ids[i], nivel);
		tile.actor = actor;
		return actor;
	});
}
