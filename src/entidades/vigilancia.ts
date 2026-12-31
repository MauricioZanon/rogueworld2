import { distanciaEntre } from '../mapa/Posicion';
import Entidad from './Entidad';
import { sonEnemigos } from './Facciones';
import { rezagados } from './rezagados';

/**
 * Lo que el jugador vigila mientras hace algo solo (seguir el camino del clic, una actividad larga): los enemigos que
 * ve y su salud. Se compara una observación con la del turno anterior: un enemigo nuevo a la vista o perder vida lo
 * interrumpen.
 */
export type Observacion = {
	enemigosVisibles: Set<Entidad>;
	salud: number | undefined;
	/** Los que lo siguen y quedaron lejos (SEM-4 de `specs/archivo/66-seguidores.md`): solo detienen a quien camina. */
	rezagados: Set<Entidad>;
};

/**
 * El primero de los que lo siguen que quedó lejos desde la observación anterior (SEM-4), o `undefined`: el que ya estaba lejos no lo vuelve a
 * detener, así que retomar el camino lo deja atrás.
 */
export function rezagadoNuevo(anterior: Observacion | undefined, actual: Observacion): Entidad | undefined {
	return anterior && [...actual.rezagados].find((seguidor) => !anterior.rezagados.has(seguidor));
}

/** Por qué se interrumpe: un enemigo nuevo a la vista (el más cercano) o, sin `enemigo`, que perdió vida. */
export type Interrupcion = { enemigo?: Entidad };

export function observar(entidad: Entidad): Observacion {
	return { enemigosVisibles: enemigosVisibles(entidad), salud: entidad.statsComp?.salud?.actual, rezagados: new Set(rezagados(entidad)) };
}

/**
 * Compara lo que ve la entidad ahora con lo que veía antes. Un enemigo que ya estaba a la vista no interrumpe; uno que
 * sale de la vista y vuelve a entrar, sí. El enemigo nuevo más cercano tiene prioridad sobre el daño. Sin una
 * observación anterior (el primer turno), no hay nada que comparar.
 */
export function buscarInterrupcion(entidad: Entidad, anterior: Observacion | undefined, actual: Observacion): Interrupcion | null {
	if (!anterior) return null;
	const nuevos = [...actual.enemigosVisibles].filter((enemigo) => !anterior.enemigosVisibles.has(enemigo));
	if (nuevos.length) {
		const distancia = (otro: Entidad) => distanciaEntre(entidad.posicion, otro.posicion);
		return { enemigo: nuevos.reduce((a, b) => (distancia(b) < distancia(a) ? b : a)) };
	}
	return actual.salud < anterior.salud ? {} : null;
}

/**
 * A cuántos tiles (Chebyshev, en su nivel) un actor activo hostil impide los pasos grandes (PLT-1 de
 * `specs/archivo/52-partidas-largas.md`): con uno más cerca, el tiempo vuelve a pasar de a un turno.
 */
export const RADIO_DE_TRANQUILIDAD = 15;

/**
 * Si entre los actores activos hay uno hostil al jugador (`sonEnemigos`) que está a `RADIO_DE_TRANQUILIDAD` tiles o menos,
 * que el jugador ve o que lo ve a él (`loVe`, el `puedeVer` del FOV: este archivo no lo importa, por los ciclos). Los
 * neutrales (los aldeanos, los animales que nadie provocó) no cuentan.
 */
export function hayHostilCerca(jugador: Entidad, activos: Iterable<Entidad>, loVe: (observador: Entidad, objetivo: Entidad) => boolean): boolean {
	/** Los actores de los tiles que ve el jugador: se arma la primera vez que hace falta. */
	let vistos: Set<Entidad> | null = null;
	for (const otro of activos) {
		if (otro === jugador || !otro.posicion || otro.aiComp?.estaActivo === false || !sonEnemigos(jugador, otro)) continue;
		if (distanciaEntre(jugador.posicion, otro.posicion) <= RADIO_DE_TRANQUILIDAD) return true;
		vistos ??= new Set([...(jugador.visionComp?.tilesVisibles ?? [])].map((tile) => tile.actor).filter((actor) => !!actor));
		if (vistos.has(otro) || loVe(otro, jugador)) return true;
	}
	return false;
}

/** Los enemigos (`sonEnemigos`) que ve la entidad: los neutrales y los aliados no interrumpen. */
export function enemigosVisibles(entidad: Entidad): Set<Entidad> {
	const enemigos = new Set<Entidad>();
	entidad.visionComp?.tilesVisibles?.forEach((tile) => {
		const otro = tile.actorVisible;
		if (otro && sonEnemigos(entidad, otro)) enemigos.add(otro);
	});
	return enemigos;
}
