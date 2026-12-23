import Mapa from '../mapa/Mapa';
import { distanciaEntre } from '../mapa/Posicion';
import { EventManager } from '../utils/event-manager/eventManager';
import RNG from '../utils/RNG/RNG';
import { duerme } from './actividades/durmiendo';
import { estaOculto } from './AI-states/emboscada';
import { Efectos } from './efectos/Efectos';
import { IDS_EFECTOS } from './efectos/RegistroDeEfectos';
import type Entidad from './Entidad';
import { sonEnemigos } from './Facciones';
import { Stats } from './stats/stats';

/**
 * Las criaturas que aterran (spec `specs/archivo/61-criaturas.md`, CRR-6): la primera vez que el jugador ve a una de cerca, tira su `WIS`; si falla, se
 * asusta un rato.
 */

/** Lo que baja (o sube) la chance de asustarse, en %, cada punto de `WIS` por encima (o por debajo) de 10. */
export const TERROR_POR_PUNTO_DE_WIS = 5;
const CHANCE_MINIMA = 5;
const CHANCE_MAXIMA = 95;

/** La chance de que el jugador se asuste al ver a la criatura, en %; 0 si no aterra. */
export function chanceDeAsustarse(jugador: Entidad, criatura: Entidad): number {
	const { aterra } = criatura.combateComp ?? {};
	if (!aterra) return 0;
	const chance = aterra.chance - (TERROR_POR_PUNTO_DE_WIS * (Stats.valor(jugador, 'WIS') - 10));
	return Math.min(CHANCE_MAXIMA, Math.max(CHANCE_MINIMA, chance));
}

/**
 * Al terminar cada turno del jugador (lo llama el `EventManager`): por cada criatura que aterra, que ve a su `radio` o menos y que no lo había hecho,
 * tira una vez. Dormido no ve. Solo usa el `RNG` si hay alguna.
 */
export function asustarse(jugador: Entidad): void {
	const visibles = jugador.visionComp?.tilesVisibles;
	if (!jugador.posicion || !visibles || duerme(jugador)) return;
	EventManager.obtenerCola().forEach((otro) => {
		const { aterra } = otro.combateComp ?? {};
		if (!aterra || otro.yaAterro || estaOculto(otro) || !otro.posicion || !sonEnemigos(jugador, otro)) return;
		if (distanciaEntre(jugador.posicion, otro.posicion) > aterra.radio || !visibles.has(Mapa.obtenerTile(otro.posicion))) return;
		otro.yaAterro = true;
		if (RNG.getRandom() * 100 < chanceDeAsustarse(jugador, otro)) Efectos.aplicar(jugador, IDS_EFECTOS.susto);
	});
}
