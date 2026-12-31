import { Eventos } from '../../utils/eventos/Eventos';
import { IdEntidad } from '../../types/types';
import { aprenderRecetas } from '../crafteo/conocimiento';
import { RegistroDeRecetas } from '../crafteo/RegistroDeRecetas';
import Definiciones from '../Definiciones';
import type Entidad from '../Entidad';
import EntidadFactory from '../EntidadFactory';
import { itemsEquipados, ranuraDe, sacarEquipo } from '../equipo';
import { agregarAlInventario, quitarDelInventario } from '../inventario';
import type Item from '../Item';
import { conoceHechizo } from '../magia/conocimiento';
import { RegistroDeHechizos } from '../magia/RegistroDeHechizos';
import Mapa from '../../mapa/Mapa';
import { Tipo } from '../Tipos';
import { ITEMS_DEL_CLARO } from './itemsDelClaro';
import type { DatosHechizo } from '../../datos/esquemas/hechizos';
import type { DatosReceta } from '../../datos/esquemas/recetas';

/**
 * Los items, las recetas y los hechizos que da el menú de debug (punto 3 de `specs/archivo/menu-de-debug.md`): sin libros, maestros
 * ni motivos, pero con los avisos de siempre.
 */

/** La mayor cantidad de una pila que se crea de una vez (DBGI-1). */
export const CANTIDAD_MAXIMA = 999;

/** Las definiciones de todos los items de los datos, por nombre. */
export function definicionesDeItems(): Entidad[] {
	return Definiciones.todas()
		.filter((definicion) => definicion.tipo === Tipo.ITEM)
		.sort((a, b) => a.nombreComp.nombre.localeCompare(b.nombreComp.nombre));
}

/**
 * Crea el item (DBGI-1): con su cantidad si es apilable o, si no, tantos como pide. Van al inventario del actor, juntándose
 * con sus pilas, aunque pase del peso máximo; con `alSuelo`, a su tile. Devuelve los items en que quedaron.
 */
export function darItem(actor: Entidad, id: string, cantidad = 1, alSuelo = false): Item[] {
	const unidades = Math.max(1, Math.min(CANTIDAD_MAXIMA, Math.round(cantidad)));
	const primero = EntidadFactory.crearItem(id as IdEntidad);
	const items = primero.apilable
		? [EntidadFactory.crearItem(id as IdEntidad, unidades)]
		: [primero, ...Array.from({ length: unidades - 1 }, () => EntidadFactory.crearItem(id as IdEntidad))];
	if (alSuelo) {
		const tile = Mapa.obtenerTile(actor.posicion);
		items.forEach((item) => tile.agregarItem(item));
		return items;
	}
	return items.map((item) => agregarAlInventario(actor, item));
}

/** Le da lo que había en el claro del inicio (`ITEMS_DEL_CLARO`), para probar sin juntarlo (BSI-2 de `specs/archivo/65-balance-de-supervivencia.md`). */
export function darItemsDelClaro(actor: Entidad): Item[] {
	return ITEMS_DEL_CLARO.flatMap(({ id, cantidad }) => darItem(actor, id, cantidad));
}

/** Saca el item (la pila entera) del inventario, también si lo tiene puesto: primero se lo quita, con sus modificadores (DBGI-2). */
export function quitarItem(actor: Entidad, item: Item): boolean {
	if (itemsEquipados(actor).includes(item)) sacarEquipo(actor, ranuraDe(item));
	return quitarDelInventario(actor, item) !== null;
}

/** Le enseña esas recetas, o todas sin `ids` (DBGI-3). Devuelve las nuevas. */
export function aprenderRecetasSinReglas(actor: Entidad, ids?: readonly string[]): DatosReceta[] {
	return aprenderRecetas(actor, ids ?? RegistroDeRecetas.todas().map(({ id }) => id));
}

/**
 * Le enseña esos hechizos, o todos sin `ids`, aunque le falte el nivel de la escuela (DBGI-4): los agrega a los aprendidos y
 * emite `aprenderHechizos`. Devuelve los nuevos.
 */
export function aprenderHechizosSinReglas(actor: Entidad, ids?: readonly string[]): DatosHechizo[] {
	const nuevos = (ids ?? RegistroDeHechizos.todos().map(({ id }) => id))
		.map((id) => RegistroDeHechizos.obtener(id))
		.filter((hechizo) => !conoceHechizo(actor, hechizo.id));
	if (nuevos.length === 0) return [];
	actor.hechizosAprendidos = [...(actor.hechizosAprendidos ?? []), ...nuevos.map(({ id }) => id)];
	Eventos.emitir('aprenderHechizos', { actor, hechizos: nuevos });
	return nuevos;
}
