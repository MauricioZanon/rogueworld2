import { DatosReceta } from '../datos/esquemas/recetas';
import Mapa from '../mapa/Mapa';
import { estaIluminado } from '../utils/FOV/luz';
import { conoceReceta } from './crafteo/conocimiento';
import { RegistroDeRecetas } from './crafteo/RegistroDeRecetas';
import type Entidad from './Entidad';
import type Item from './Item';
import { Stats } from './stats/stats';

/**
 * Leer (spec `specs/archivo/aprender-recetas.md`, punto 3): un item con `lecturaComp` (un libro, un patrón) enseña sus recetas. Leerlo
 * es la actividad `leer` (`actividades/leer.ts`), que pide luz y, si no es `soloDibujos`, saber leer (el flag `LEE`).
 */

export const NADA_QUE_APRENDER = 'There\'s nothing to learn from it.';
export const NO_SABE_LEER = 'You can\'t read.';
export const YA_SABE_TODO = 'You already know everything in it.';
export const DEMASIADO_OSCURO = 'It\'s too dark to read.';

const MS_POR_SEGUNDO = 1000;

/** Si el actor sabe leer (APD-5). */
export function sabeLeer(actor: Entidad): boolean {
	return actor.flags.has('LEE');
}

/** Las recetas del item que el actor todavía no conoce, en el orden del item. */
export function recetasPorAprender(actor: Entidad, item: Item): DatosReceta[] {
	return (item.lecturaComp?.recetas ?? []).map((id) => RegistroDeRecetas.obtener(id)).filter((receta) => !conoceReceta(actor, receta));
}

/**
 * Por qué el actor no puede leer el item ahora (LEE-1), o `undefined` si puede: que no enseñe nada, que no sepa leer
 * (salvo un patrón), que ya sepa todo lo que enseña o que su tile esté a oscuras.
 */
export function motivoParaNoLeer(actor: Entidad, item: Item): string | undefined {
	const lectura = item.lecturaComp;
	if (!lectura) return NADA_QUE_APRENDER;
	if (!lectura.soloDibujos && !sabeLeer(actor)) return NO_SABE_LEER;
	if (recetasPorAprender(actor, item).length === 0) return YA_SABE_TODO;
	if (!actor.posicion || !estaIluminado(Mapa.obtenerTile(actor.posicion))) return DEMASIADO_OSCURO;
	return undefined;
}

/** Cuánto tarda el actor en leer el item, en ms (LEE-2): su `tiempo` dividido por el `aprendizaje`. */
export function duracionDeLectura(actor: Entidad, item: Item): number {
	return Math.round(item.lecturaComp.tiempo * MS_POR_SEGUNDO * 100 / Stats.valor(actor, 'aprendizaje'));
}
