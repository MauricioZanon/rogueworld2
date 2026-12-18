import type Entidad from '../Entidad';
import type Item from '../Item';

/**
 * Lo que conoce el personaje (spec `specs/archivo/ayuda-en-el-juego.md`, sección 2): los ids de lo que vio, por categoría, para la
 * enciclopedia. Se anota por definición (ver un goblin anota `goblin`), solo lo que se ve, nunca lo recordado. Solo el
 * jugador tiene enciclopedia: un NPC no anota nada. No usa el `RNG` ni cambia el mundo. Sin imports de valores: lo usa
 * el FOV, y así no arma ciclos.
 */

/** Las categorías de la enciclopedia, en el orden de sus pestañas. */
export const CATEGORIAS_DE_LA_ENCICLOPEDIA = ['criaturas', 'items', 'efectos', 'lugares'] as const;

export type CategoriaDeLaEnciclopedia = typeof CATEGORIAS_DE_LA_ENCICLOPEDIA[number];

/** Los ids que conoce, por categoría, en el orden en que los anotó. Estado de la instancia (`actor.enciclopedia`). */
export type Enciclopedia = Record<CategoriaDeLaEnciclopedia, Set<string>>;

export function enciclopediaVacia(): Enciclopedia {
	return { criaturas: new Set(), items: new Set(), efectos: new Set(), lugares: new Set() };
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
		if (tile.actor && tile.actor !== actor) anotar(actor, 'criaturas', tile.actor.id);
		anotarItems(actor, tile.itemsVisibles);
		if (tile.feature) anotar(actor, 'lugares', tile.feature.id);
		if (tile.terreno) anotar(actor, 'lugares', tile.terreno.id);
	});
	const inventario = actor.inventarioComp;
	if (inventario) {
		anotarItems(actor, inventario.items);
		anotarItems(actor, Object.values(inventario.equipo ?? {}));
	}
	if (actor.montando) anotar(actor, 'criaturas', actor.montando.id);
	actor.efectos?.forEach((efecto) => anotar(actor, 'efectos', efecto.id));
}
