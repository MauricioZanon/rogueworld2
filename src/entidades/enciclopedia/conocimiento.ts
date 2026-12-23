import type { TipoDeDaño } from '../../datos/esquemas/componentes';
import type Entidad from '../Entidad';
import type Item from '../Item';

/**
 * Lo que conoce el personaje (spec `specs/archivo/25-ayuda-en-el-juego.md`, sección 2): los ids de lo que vio, por categoría, para la
 * enciclopedia. Se anota por definición (ver un goblin anota `goblin`), solo lo que se ve, nunca lo recordado. Solo el
 * jugador tiene enciclopedia: un NPC no anota nada. No usa el `RNG` ni cambia el mundo. Sin imports de valores: lo usa
 * el FOV, y así no arma ciclos.
 */

/**
 * Las categorías que se anotan, en el orden de sus pestañas: `terrenos` son los terrenos y las features. Las locaciones
 * también tienen pestaña, pero no se anotan: salen de lo que el personaje sabe del mapa del mundo (ver
 * `entradasDeLocaciones` en `mapaDelMundo/conocimiento.ts`).
 */
export const CATEGORIAS_DE_LA_ENCICLOPEDIA = ['criaturas', 'items', 'efectos', 'terrenos'] as const;

export type CategoriaDeLaEnciclopedia = typeof CATEGORIAS_DE_LA_ENCICLOPEDIA[number];

/** Las pestañas de la enciclopedia, en orden: las categorías que se anotan y, al final, las locaciones (`Places`). */
export const PESTAÑAS_DE_LA_ENCICLOPEDIA = [...CATEGORIAS_DE_LA_ENCICLOPEDIA, 'locaciones'] as const;

export type PestañaDeLaEnciclopedia = typeof PESTAÑAS_DE_LA_ENCICLOPEDIA[number];

/** Si la pestaña es de una categoría que se anota (todas menos las locaciones). */
export function esCategoriaQueSeAnota(pestaña: PestañaDeLaEnciclopedia): pestaña is CategoriaDeLaEnciclopedia {
	return pestaña !== 'locaciones';
}

/** Los ids que conoce, por categoría, en el orden en que los anotó. Estado de la instancia (`actor.enciclopedia`). */
export type Enciclopedia = Record<CategoriaDeLaEnciclopedia, Set<string>>;

export function enciclopediaVacia(): Enciclopedia {
	return { criaturas: new Set(), items: new Set(), efectos: new Set(), terrenos: new Set() };
}

/** Si el personaje conoce la entrada. */
export function conoce(actor: Entidad, categoria: CategoriaDeLaEnciclopedia, id: string): boolean {
	return !!actor.enciclopedia?.[categoria].has(id);
}

/** Anota la entrada (si ya la conocía, no hace nada). Un actor que no es el jugador no anota nada (ENCC-6). */
export function anotar(actor: Entidad, categoria: CategoriaDeLaEnciclopedia, id: string): void {
	if (!actor.flags.has('JUGADOR')) return;
	actor.enciclopedia ??= enciclopediaVacia();
	actor.enciclopedia[categoria].add(id);
}

/**
 * Lo que el jugador puede descubrir de una criatura además de haberla visto (CRU-1 de `specs/archivo/61-criaturas.md`): que resiste un tipo de daño,
 * que casi nada la lastima, que se regenera, que se levanta y, de un jefe, que murió.
 */
export type RasgoDescubierto = `resiste:${ TipoDeDaño }` | 'soloLoDaña' | 'regenera' | 'seLevanta' | 'vencido';

/** Los rasgos que descubrió de esa criatura (por el id de su definición), en orden. */
export function rasgosDescubiertosDe(actor: Entidad | null | undefined, criatura: string): readonly RasgoDescubierto[] {
	return actor?.rasgosDescubiertos?.[criatura] ?? [];
}

/** Anota el rasgo de la criatura (si ya lo sabía, nada). Como `anotar`, solo el jugador. */
export function anotarRasgo(actor: Entidad, criatura: string, rasgo: RasgoDescubierto): void {
	if (!actor.flags.has('JUGADOR')) return;
	const sabidos = rasgosDescubiertosDe(actor, criatura);
	if (!sabidos.includes(rasgo)) actor.rasgosDescubiertos = { ...actor.rasgosDescubiertos, [criatura]: [...sabidos, rasgo] };
}

/** Anota los items (por su definición). */
export function anotarItems(actor: Entidad, items: Iterable<Item>): void {
	for (const item of items) anotar(actor, 'items', item.id);
}

/**
 * Anota lo que el actor ve (ENCC-2): en sus tiles visibles, los actores (salvo él mismo), los items visibles, las
 * features y los terrenos; además, lo que lleva y lo que tiene puesto, la montura que monta y sus efectos activos. No
 * lee tiles fuera de lo que ve, así que no genera chunks.
 */
export function anotarLoVisible(actor: Entidad): void {
	if (!actor.flags.has('JUGADOR')) return;
	actor.visionComp?.tilesVisibles?.forEach((tile) => {
		if (tile.actorVisible && tile.actorVisible !== actor) anotar(actor, 'criaturas', tile.actorVisible.id);
		anotarItems(actor, tile.itemsVisibles);
		if (tile.feature) anotar(actor, 'terrenos', tile.feature.id);
		if (tile.terreno) anotar(actor, 'terrenos', tile.terreno.id);
	});
	const inventario = actor.inventarioComp;
	if (inventario) {
		anotarItems(actor, inventario.items);
		anotarItems(actor, Object.values(inventario.equipo ?? {}));
	}
	if (actor.montando) anotar(actor, 'criaturas', actor.montando.id);
	actor.efectos?.forEach((efecto) => anotar(actor, 'efectos', efecto.id));
}
