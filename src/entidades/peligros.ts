import Mapa from '../mapa/Mapa';
import { Efectos } from './efectos/Efectos';
import type Entidad from './Entidad';
import { peligroPara } from './transitabilidad';

/**
 * Le aplica (o le renueva) al actor el efecto del peligro del terreno en el que está, si tiene uno para él (PELT-3 de
 * `specs/archivo/transitabilidad-por-actor.md`): el agua moja. Lo llaman `Avanzar` al entrar y el `EventManager` al terminar el turno. Un
 * actor inactivo (muerto o dormido por la simulación) no lo sufre.
 */
export function sufrirPeligro(actor: Entidad): void {
	if (!actor.posicion || (actor.aiComp && !actor.aiComp.estaActivo)) return;
	const peligro = peligroPara(actor, Mapa.obtenerTile(actor.posicion));
	if (peligro) Efectos.aplicar(actor, peligro.efecto);
}
