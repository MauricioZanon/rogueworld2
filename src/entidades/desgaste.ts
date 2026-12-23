import { Eventos } from '../utils/eventos/Eventos';
import { durabilidadDe, estadoDeDesgaste } from './durabilidad';
import { actualizarPortador } from './efectos/luzDeEfectos';
import type Entidad from './Entidad';
import { fuenteDelEquipo, itemsEquipados, modificadoresDe } from './equipo';
import type Item from './Item';
import { Stats } from './stats/stats';

/**
 * Lo que gasta los items y lo que los deja enteros (spec `specs/archivo/54-desgaste-y-reparacion.md`, punto 2). En qué estado está cada uno y
 * qué le hace, en `durabilidad.ts`; quién repara y qué pide, en `reparacion.ts`.
 */

/**
 * Le gasta esos usos al item de `dueño` (DUD-1), hasta 0. Emite `itemGastado` al dejar de estar entero y `itemRoto` al llegar a 0. Uno roto
 * que tenía puesto sigue puesto, pero pierde sus modificadores (DUG-3). Uno que no se gasta, o que ya está roto, queda como está.
 */
export function gastar(item: Item, dueño: Entidad, cantidad = 1): void {
	const antes = estadoDeDesgaste(item);
	const queda = durabilidadDe(item);
	if (queda === undefined || antes === 'roto') return;
	item.durabilidad = Math.max(0, queda - cantidad);
	const estado = estadoDeDesgaste(item);
	if (estado === 'roto') {
		actualizarLoPuesto(item, dueño);
		Eventos.emitir('itemRoto', { item, dueño });
	} else if (antes === 'entero' && estado !== 'entero') {
		Eventos.emitir('itemGastado', { item, dueño });
	}
}

/** Lo deja entero (RPR-3). Si estaba roto y puesto, vuelve a dar sus modificadores. */
export function dejarEntero(item: Item, dueño: Entidad): void {
	delete item.durabilidad;
	actualizarLoPuesto(item, dueño);
}

/** Vuelve a poner los modificadores del item, si lo tiene puesto: ninguno si está roto. Lo que concede puede dar luz. */
function actualizarLoPuesto(item: Item, dueño: Entidad): void {
	if (!itemsEquipados(dueño).includes(item)) return;
	Stats.quitarModificadores(dueño, fuenteDelEquipo(item));
	modificadoresDe(item).forEach((modificador) => Stats.agregarModificador(dueño, modificador));
	actualizarPortador(dueño);
}
