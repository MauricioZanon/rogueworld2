import { distanciaEntre } from '../mapa/Posicion';
import Tile from '../mapa/Tile';
import { EventManager } from '../utils/event-manager/eventManager';
import { Eventos } from '../utils/eventos/Eventos';
import { Actividades } from './actividades/Actividades';
import { duerme } from './actividades/durmiendo';
import Entidad from './Entidad';
import { Facciones } from './Facciones';

/** Lo que dice la actividad del jugador cuando lo despierta un ruido. */
export const LO_DESPERTO_UN_RUIDO = 'a loud noise woke you up';

/**
 * Un ruido fuerte en el tile (spec `specs/archivo/cerraduras-y-barreras.md`, ROM-4): forzar una cerradura con una pata de cabra, romper
 * una puerta. Los NPC activos (los de la cola) de ese nivel a `radio` tiles o menos que están en `idle` o `searching`
 * y no son quien lo hizo, ni sus aliados, ni animales, van a ver qué pasó: pasan a `combat` con `ultimaPosicionVista`
 * en el tile, sin actuar ahora (como con un aviso: si no encuentran a nadie, buscan ahí). Al jugador que duerme a esa
 * distancia lo despierta. Emite `ruido`. No hay sigilo todavía: el ruido no depende de nada más. Sin dependencias de
 * `Acciones`: lo usan las acciones.
 */
export function hacerRuido(tile: Tile, radio: number, actor?: Entidad): void {
	const oyentes: Entidad[] = [];
	for (const otro of EventManager.obtenerCola()) {
		if (!oye(otro, tile, radio)) continue;
		if (duerme(otro)) {
			Actividades.interrumpir(otro, LO_DESPERTO_UN_RUIDO);
		}
		if (!vaAVer(otro, actor)) continue;
		const ia = otro.aiComp;
		ia.ultimaPosicionVista = { ...tile.posicion };
		ia.busqueda = undefined;
		ia.estadoActual = 'combat';
		oyentes.push(otro);
	}
	Eventos.emitir('ruido', { tile, radio, actor, oyentes });
}

function oye(otro: Entidad, tile: Tile, radio: number): boolean {
	return !!otro.posicion && otro.posicion.cz === tile.posicion.cz && distanciaEntre(otro.posicion, tile.posicion) <= radio;
}

/** Si el NPC va a ver qué fue el ruido: no el jugador, ni quien lo hizo, ni sus aliados, ni los animales. */
function vaAVer(otro: Entidad, actor?: Entidad): boolean {
	if (otro === actor || !otro.aiComp || otro.flags.has('JUGADOR') || otro.flags.has('ANIMAL')) return false;
	if (otro.aiComp.estadoActual !== 'idle' && otro.aiComp.estadoActual !== 'searching') return false;
	return !actor || Facciones.entre(actor, otro) !== 'aliado';
}
