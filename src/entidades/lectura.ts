import { DatosHechizo } from '../datos/esquemas/hechizos';
import { DatosReceta } from '../datos/esquemas/recetas';
import Mapa from '../mapa/Mapa';
import { estaIluminado } from '../utils/FOV/luz';
import { conoceReceta } from './crafteo/conocimiento';
import { RegistroDeRecetas } from './crafteo/RegistroDeRecetas';
import { DEMASIADO_DOLOR_PARA_LEER, leDuele } from './dolor';
import type Entidad from './Entidad';
import type Item from './Item';
import { hechizosQuePuedeAprender, motivoParaNoAprenderNinguno } from './magia/conocimiento';
import { RegistroDeHechizos } from './magia/RegistroDeHechizos';
import { Skills } from './skills/Skills';
import { Stats } from './stats/stats';

/**
 * Leer (spec `specs/archivo/22-aprender-recetas.md`, punto 3, y `specs/archivo/35-aprender-hechizos.md`, punto 2): un item con `lecturaComp` (un libro,
 * un patrón, un grimorio) enseña sus recetas y sus hechizos; un manual, un poco de su skill cada vez que se lee (LIBR-1 de
 * `specs/archivo/60-materiales-y-equipo.md`); y un pergamino se estudia para aprender su hechizo (y se deshace). Es
 * la actividad `leer` (`actividades/leer.ts`), que pide luz y, si no es `soloDibujos`, saber leer (el flag `LEE`).
 */

export const NADA_QUE_APRENDER = 'There\'s nothing to learn from it.';
export const NO_SABE_LEER = 'You can\'t read.';
export const YA_SABE_TODO = 'You already know everything in it.';
/** Un manual que ya no enseña nada: el lector llegó a su nivel `hasta`. */
export const YA_ENSENO_TODO = 'You\'ve learned all this book can teach you.';
export const DEMASIADO_OSCURO = 'It\'s too dark to read.';

/** Lo que lleva estudiar un pergamino con `aprendizaje` 100 (LEH-4): 20 minutos, más uno por punto de dificultad del hechizo. */
export const TIEMPO_DE_ESTUDIO = 20 * 60;
export const TIEMPO_DE_ESTUDIO_POR_DIFICULTAD = 60;

const MS_POR_SEGUNDO = 1000;

/** Si el actor sabe leer (APD-5). */
export function sabeLeer(actor: Entidad): boolean {
	return actor.flags.has('LEE');
}

/** Si el item enseña algo leyéndolo: un libro, un patrón, un grimorio o un pergamino. */
export function seLee(item: Item): boolean {
	return !!item.lecturaComp || !!item.pergaminoComp;
}

/** Los ids de los hechizos que enseña el item: los de un grimorio o el de un pergamino. */
export function hechizosDelItem(item: Item): string[] {
	if (item.lecturaComp?.hechizos) return [...item.lecturaComp.hechizos];
	return item.pergaminoComp ? [item.pergaminoComp.hechizo] : [];
}

/** Las recetas del item que el actor todavía no conoce, en el orden del item. */
export function recetasPorAprender(actor: Entidad, item: Item): DatosReceta[] {
	return (item.lecturaComp?.recetas ?? []).map((id) => RegistroDeRecetas.obtener(id)).filter((receta) => !conoceReceta(actor, receta));
}

/** Los hechizos del item que el actor puede aprender ahora (LEH-2): no los conoce y tiene el nivel de su escuela. */
export function hechizosPorAprender(actor: Entidad, item: Item): DatosHechizo[] {
	return hechizosQuePuedeAprender(actor, hechizosDelItem(item));
}

/** Si el manual todavía le enseña su skill (LIBR-1): no llegó a su nivel `hasta`. `false` si no enseña ninguna. */
export function ensenaLaSkill(actor: Entidad, { lecturaComp }: Pick<Entidad, 'lecturaComp'>): boolean {
	const { skill } = lecturaComp ?? {};
	return !!skill && Skills.nivel(actor, skill.id) < skill.hasta;
}

/**
 * Por qué el actor no puede leer el item ahora (LEH-3), o `undefined` si puede: que no enseñe nada, que no sepa leer (salvo un
 * patrón), que no tenga nada que aprender de él (ya lo sabe todo o le falta el nivel para lo que no sabe) o que su tile esté a
 * oscuras o que le duela demasiado (DLR-3 de `specs/archivo/50-partes-del-cuerpo.md`).
 */
export function motivoParaNoLeer(actor: Entidad, item: Item): string | undefined {
	if (!seLee(item)) return NADA_QUE_APRENDER;
	if (!item.lecturaComp?.soloDibujos && !sabeLeer(actor)) return NO_SABE_LEER;
	if (recetasPorAprender(actor, item).length === 0 && !ensenaLaSkill(actor, item)) {
		const hechizos = hechizosDelItem(item);
		const yaEsta = item.lecturaComp?.skill ? YA_ENSENO_TODO : YA_SABE_TODO;
		const motivo = hechizos.length ? motivoParaNoAprenderNinguno(actor, hechizos, yaEsta) : yaEsta;
		if (motivo) return motivo;
	}
	if (!actor.posicion || !estaIluminado(Mapa.obtenerTile(actor.posicion))) return DEMASIADO_OSCURO;
	return leDuele(actor, 'muyFuerte') ? DEMASIADO_DOLOR_PARA_LEER : undefined;
}

/** Lo que lleva estudiar el pergamino, en segundos con `aprendizaje` 100 (LEH-4). */
export function tiempoDeEstudio(hechizo: DatosHechizo): number {
	return TIEMPO_DE_ESTUDIO + (TIEMPO_DE_ESTUDIO_POR_DIFICULTAD * hechizo.dificultad);
}

/** Cuánto tarda el actor en leer el item, en ms (LEE-2, LEH-4): su `tiempo` (o el de estudio del pergamino) dividido por el `aprendizaje`. */
export function duracionDeLectura(actor: Entidad, item: Pick<Entidad, 'lecturaComp' | 'pergaminoComp'>): number {
	const segundos = item.lecturaComp?.tiempo ?? tiempoDeEstudio(RegistroDeHechizos.obtener(item.pergaminoComp.hechizo));
	return Math.round(segundos * MS_POR_SEGUNDO * 100 / Stats.valor(actor, 'aprendizaje'));
}
