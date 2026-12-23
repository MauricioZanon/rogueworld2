import { aceptaNivel } from '../../datos/esquemas/niveles';
import type Item from '../../entidades/Item';
import { IdEntidad } from '../../types/types';
import { Azar, cantidadAlAzar, elegirPorPeso } from '../../utils/porPeso';
import RNG from '../../utils/RNG/RNG';
import { limitar } from '../nivelDelMundo';
import type { ItemDelPlano } from './plano';
import { RegistroDeBotin } from './RegistroDeBotin';

/** Entre qué fracciones de su durabilidad está lo que se encuentra (DUG-4 de `specs/archivo/54-desgaste-y-reparacion.md`). */
export const DURABILIDAD_MINIMA_DEL_BOTIN = 0.3;
export const DURABILIDAD_MAXIMA_DEL_BOTIN = 0.9;

/** Gasta los items que se gastan (DUG-4), con una tirada del `RNG` en curso por cada uno: lo que se encuentra ya se usó. */
export function gastarBotin(items: readonly Item[]): void {
	items.forEach((item) => {
		if (item.durabilidadMaxima === undefined) return;
		const minima = Math.ceil(item.durabilidadMaxima * DURABILIDAD_MINIMA_DEL_BOTIN);
		item.durabilidad = RNG.getRandomEntre(minima, Math.floor(item.durabilidadMaxima * DURABILIDAD_MAXIMA_DEL_BOTIN));
	});
}

/** La tabla de los contenedores de una locación que no nombra la suya en `locaciones.json`. */
export const TABLA_GENERAL = 'general';

/**
 * `cuantos` sorteos en esa tabla de `botin.json` (spec `specs/archivo/57-niveles-del-mundo.md`, BTN-2), por peso entre las entradas que
 * aceptan el nivel del mundo; una entrada que nombra otra tabla sortea en ella. Lanza un error si la tabla no existe.
 */
export function botin(tabla: string, nivel: number, cuantos: number, azar: Azar = () => RNG.getRandom()): ItemDelPlano[] {
	return Array.from({ length: cuantos }, () => sortear(tabla, limitar(nivel), azar));
}

/** Que haya algo en cada nivel y que ninguna tabla se nombre a sí misma se validó al cargar los datos. */
function sortear(tabla: string, nivel: number, azar: Azar): ItemDelPlano {
	const { entradas } = RegistroDeBotin.obtener(tabla);
	const elegida = elegirPorPeso(entradas.filter(({ niveles }) => aceptaNivel(niveles, nivel)), azar);
	if (elegida.tabla !== undefined) return sortear(elegida.tabla, nivel, azar);
	return { id: elegida.id as IdEntidad, cantidad: cantidadAlAzar(elegida.cantidad ?? 1, azar) };
}
