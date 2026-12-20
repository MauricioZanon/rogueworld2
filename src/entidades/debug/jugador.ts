import { TAMAÑO_CHUNK } from '../../mapa/Chunk';
import Mapa from '../../mapa/Mapa';
import { EventManager } from '../../utils/event-manager/eventManager';
import { actualizarVision } from '../../utils/FOV/FOV';
import Actor from '../Actor';
import { Efectos } from '../efectos/Efectos';
import type Entidad from '../Entidad';
import { Mana } from '../magia/mana';
import { Necesidades } from '../necesidades/Necesidades';
import { llenarStamina } from '../stamina';
import { Atributo, Stats } from '../stats/stats';

/**
 * Lo que el menú de debug le hace al jugador (punto 2 de `specs/archivo/menu-de-debug.md`). Sirve también para cualquier actor (el
 * inspector de actores cura y cambia la vida con estas funciones). Nada consume el turno: son cambios instantáneos con el
 * juego en pausa.
 */

/** El valor más bajo y el más alto que se le puede dar a un atributo base (DBGJ-5). */
export const ATRIBUTO_MINIMO = 1;
export const ATRIBUTO_MAXIMO = 30;

/**
 * Lo cura del todo (DBGJ-1): la vida, el maná y la stamina al máximo, las carencias en 0 (con sus umbrales), sin los efectos activos,
 * sin daño en las partes del cuerpo y sin dolor.
 * Lo que concede el equipo no es un efecto activo: sigue.
 */
export function curarDelTodo(actor: Entidad): void {
	const salud = actor.statsComp?.salud;
	if (salud) salud.actual = Stats.valor(actor, 'saludMaxima');
	Mana.llenar(actor);
	llenarStamina(actor);
	Necesidades.de(actor).forEach(({ id }) => Necesidades.fijar(actor, id, 0));
	[...Efectos.activos(actor)].forEach(({ id }) => Efectos.quitar(actor, id));
	delete actor.partes;
	delete actor.dolor;
}

/**
 * Revive al jugador muerto (DBGJ-2): lo vuelve a poner en el tile donde murió o en el libre más cercano, curado del todo y
 * en la cola de turnos, y la partida deja de estar terminada. Devuelve si pudo (con la partida en curso o sin un tile libre
 * cerca, no hace nada).
 */
export function revivir(jugador: Entidad): boolean {
	if (!EventManager.partidaTerminada() || !jugador.posicion) return false;
	const tile = Mapa.buscarTileLibreCercano(jugador.posicion, TAMAÑO_CHUNK, () => true, jugador);
	if (!tile) return false;
	tile.actor = jugador;
	if (jugador.aiComp) jugador.aiComp.estaActivo = true;
	EventManager.agregar(jugador);
	EventManager.reanudarPartida();
	curarDelTodo(jugador);
	actualizarVision(jugador);
	return true;
}

/** Pone la vida actual en ese valor, entre 1 y la máxima (DBGJ-4). */
export function fijarSalud(actor: Entidad, valor: number): void {
	const salud = actor.statsComp?.salud;
	if (!salud) return;
	salud.actual = Math.max(1, Math.min(Stats.valor(actor, 'saludMaxima'), Math.round(valor)));
}

/** El valor base de un atributo: el de la definición más lo elegido, sin modificadores. */
export function atributoBase(actor: Entidad, atributo: Atributo): number {
	return Stats.baseDeLaDefinicion(actor, atributo) + (actor.atributos?.[atributo] ?? 0);
}

/**
 * Le da al atributo ese valor base, entre `ATRIBUTO_MINIMO` y `ATRIBUTO_MAXIMO` (DBGJ-5): cambia lo elegido, así que los
 * modificadores se siguen sumando encima. Si la vida máxima bajó de la actual, la actual baja con ella.
 */
export function fijarAtributo(actor: Actor, atributo: Atributo, valor: number): void {
	const base = Math.max(ATRIBUTO_MINIMO, Math.min(ATRIBUTO_MAXIMO, Math.round(valor)));
	actor.cambiarAtributos({ ...actor.atributos, [atributo]: base - Stats.baseDeLaDefinicion(actor, atributo) });
	recortarSalud(actor);
}

/** Pone el maná en ese valor, entre 0 y el máximo (DBGJ-8). */
export function fijarMana(actor: Entidad, valor: number): void {
	const maximo = Mana.maximo(actor);
	if (valor >= maximo) {
		Mana.llenar(actor);
	} else {
		actor.mana = Math.max(0, valor);
	}
}

/** Le agrega el trait si no lo tenía elegido, o se lo quita (DBGJ-10). Devuelve si ahora lo tiene. */
export function alternarTrait(actor: Actor, id: string): boolean {
	const tiene = actor.traits.includes(id);
	actor.cambiarTraits(tiene ? actor.traits.filter((otro) => otro !== id) : [...actor.traits, id]);
	recortarSalud(actor);
	return !tiene;
}

/** Si la vida máxima bajó de la actual, la actual baja con ella (como hace `Stats` con los modificadores). */
function recortarSalud(actor: Entidad): void {
	const salud = actor.statsComp?.salud;
	if (!salud) return;
	salud.actual = Math.min(salud.actual, Stats.valor(actor, 'saludMaxima'));
}
