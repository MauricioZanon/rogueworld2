import { DatosBioma } from '../../datos/esquemas/biomas';
import { IdEntidad } from '../../types/types';
import RNG from '../../utils/RNG/RNG';
import { biomaDelSubsueloEn, biomaDelTileEn } from '../biomas/biomas';
import { percentil } from '../biomas/clima';
import { PosicionGlobal } from '../Posicion';

/**
 * Lo que pone el bioma en cada lugar: el terreno de su capa y sus recursos. Aparte de `ChunkFactory`, que además pone las escaleras naturales,
 * porque dónde están depende de esto (`mapa/subsuelo/descensos.ts`). Solo los ids: sale de la semilla y de los datos.
 */

/** El canal de `RNG.getAleatorioDePosicion` de los recursos: independiente de la variación del fondo (canal 0). */
export const CANAL_DE_RECURSOS = 1;

/** El desvío estándar del ruido de detalle (`RNG.getNoise` / 255, medido): con él se pasa a percentiles. */
const DESVIO_DEL_DETALLE = 0.14;

export type ItemRecolectado = NonNullable<NonNullable<DatosBioma['recursos']>[string][number]['item']>;
export type Recurso = { terreno: IdEntidad; feature: IdEntidad | null; item: ItemRecolectado | null };

/** El bioma que elige el terreno de esa posición, en cualquier nivel. */
export function biomaDelTerreno ({ x, y, z }: PosicionGlobal): DatosBioma {
	return z > 0 ? biomaDelSubsueloEn(x, y, z) : biomaDelTileEn(x, y);
}

/**
 * El terreno de un tile en su bioma: el de la capa de su ruido de detalle (en percentiles, con la escala
 * del bioma) y, con el número del tile (`azar`, de 0 a 1), el recurso de ese terreno: las chances se acumulan en el orden
 * de los datos (sin los que en ese nivel del subsuelo todavía no están). Los ids ya se validaron al cargar los biomas.
 */
export function recursoNatural (bioma: DatosBioma, { x, y, z }: PosicionGlobal, azar: number): Recurso {
	const terreno = terrenoDelBioma(bioma, { x, y, z });
	let acumulado = 0;
	for (const recurso of bioma.recursos?.[terreno] ?? []) {
		if (recurso.desde !== undefined && z < recurso.desde) continue;
		acumulado += recurso.chance;
		if (azar < acumulado) {
			return {
				terreno: (recurso.terreno ?? terreno) as IdEntidad,
				feature: (recurso.feature ?? null) as IdEntidad | null,
				item: recurso.item ?? null,
			};
		}
	}
	return { terreno, feature: null, item: null };
}

/** El terreno de la capa del bioma que le toca a esa posición, sin los recursos. */
export function terrenoDelBioma (bioma: DatosBioma, { x, y, z }: PosicionGlobal): IdEntidad {
	const escala = bioma.terreno.escala ?? 1;
	const ruido = percentil(RNG.getNoise(x * escala, y * escala, z) / 255, DESVIO_DEL_DETALLE);
	const { capas } = bioma.terreno;
	return (capas.find(({ hasta }) => hasta === undefined || ruido < hasta) ?? capas[capas.length - 1]).id as IdEntidad;
}
