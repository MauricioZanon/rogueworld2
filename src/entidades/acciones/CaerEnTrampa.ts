import type Tile from '../../mapa/Tile';
import { Eventos } from '../../utils/eventos/Eventos';
import RNG from '../../utils/RNG/RNG';
import { lastimarParte } from '../cuerpo';
import { salvarAlInvulnerable } from '../debug/interruptores';
import { dolerle } from '../dolor';
import { Efectos } from '../efectos/Efectos';
import type Entidad from '../Entidad';
import { partesParaAndar } from '../partes';
import { trampaDe, vuela } from '../trampas';
import Morir, { comoJefe } from './Morir';

/**
 * El actor, que acaba de entrar al tile, cae en su trampa, si tiene una (TRP-3 de `specs/archivo/56-refugio-y-base.md`): el `daño`, en una pierna al
 * azar (en un cuerpo sin partes, solo a la vida), el `efecto` en ella y los turnos de `atrapa`, que se le suman al costo del paso. Emite
 * `caerEnTrampa` y, si lo mata, `muerte`. No es una acción: la llama `Avanzar` después de mover al actor.
 */
export default (actor: Entidad, tile: Tile): void => {
	const trampa = trampaDe(tile);
	const salud = actor.statsComp?.salud;
	// Quien vuela pasa por encima (CRR-5 de `specs/archivo/61-criaturas.md`).
	if (!trampa || !salud || vuela(actor)) return;
	const definicion = tile.feature;
	const daño = RNG.getRandomEntre(trampa.daño.min, trampa.daño.max);
	const piernas = partesParaAndar(actor);
	const parte = piernas.length ? piernas[RNG.getRandomHasta(piernas.length)].id : undefined;
	const causa = lastimarParte(actor, parte, daño);
	salud.actual = causa ? 0 : salud.actual - daño;
	salvarAlInvulnerable(actor);
	dolerle(actor, daño, parte);
	const mata = salud.actual <= 0;
	Eventos.emitir('caerEnTrampa', { actor, tile, trampa: definicion, daño, mata, ...(parte ? { parte } : {}) });
	if (mata) {
		Morir(actor);
		Eventos.emitir('muerte', { objetivo: actor, tile, causa: `a ${ definicion.nombreComp.nombre }`, ...comoJefe(actor) });
		return;
	}
	Efectos.aplicar(actor, trampa.efecto, { parte });
	if (actor.aiComp) actor.aiComp.multiplicadorDeCosto += definicion.atrapa ?? 0;
};
