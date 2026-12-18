import Mapa from '../mapa/Mapa';
import { Efectos } from './efectos/Efectos';
import type Entidad from './Entidad';
import { peligrosPara } from './transitabilidad';

/**
 * Le aplica (o le renueva) al actor los efectos de los peligros del terreno en el que está, los que le tocan (PELT-3 de
 * `specs/archivo/36-transitabilidad-por-actor.md`): el agua moja. Lo llaman `Avanzar` al entrar y el `EventManager` al terminar el turno. Un
 * actor inactivo (muerto o dormido por la simulación) no lo sufre.
 */
export function sufrirPeligro(actor: Entidad): void {
	if (!actor.posicion || (actor.aiComp && !actor.aiComp.estaActivo)) return;
	peligrosPara(actor, Mapa.obtenerTile(actor.posicion)).forEach(({ efecto }) => Efectos.aplicar(actor, efecto));
}
