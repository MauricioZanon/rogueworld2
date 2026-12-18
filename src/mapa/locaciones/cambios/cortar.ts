import EntidadFactory from '../../../entidades/EntidadFactory';
import { IdEntidad } from '../../../types/types';
import RNG from '../../../utils/RNG/RNG';
import Tile from '../../Tile';
import { alcanzablesDesde, Corte, cortesPosibles, Estructura, quedaSuficienteLibre, vecinosDe } from '../estructura';

/** El ancho de la garganta más ancha que tapa, donde no hay ningún paso de un tile: una cueva abierta, con muchos circuitos. */
const ANCHO_MAXIMO = 5;

/**
 * Tapa hasta `cortes` pasos con ese terreno, al azar y de a uno: tapar uno cambia los que quedan (VARE-6 de
 * `specs/archivo/47-variantes-de-locaciones.md`). Dos no cortan la misma parte, y siempre queda la parte libre (VARB-1). Si no hay ningún paso, tapa la
 * garganta más angosta que encuentra; si tampoco hay, no corta.
 */
export function cortar(estructura: Estructura, { terreno, cortes }: { terreno: string, cortes: number }): void {
	// La referencia ya se validó al cargar los datos.
	const barrera = EntidadFactory.obtenerDefinicion(terreno as IdEntidad);
	const hechos: Corte[] = [];
	for (let i = 0; i < cortes; i++) {
		let posibles = posiblesSinRepetir(estructura, hechos, 1);
		for (let ancho = 2; !hechos.length && !posibles.length && ancho <= ANCHO_MAXIMO; ancho++) {
			posibles = posiblesSinRepetir(estructura, hechos, ancho);
		}
		if (!posibles.length) return;
		const corte = RNG.getElementoRandom(posibles);
		corte.tiles.forEach((tile) => {
			tile.terreno = barrera;
		});
		hechos.push(corte);
	}
}

function posiblesSinRepetir(estructura: Estructura, hechos: readonly Corte[], ancho: number): Corte[] {
	const alcanzables = alcanzablesDesde(estructura);
	return cortesPosibles(estructura, ancho).filter((corte) => (
		!hechos.some((hecho) => quedaDelOtroLado(estructura, alcanzables, hecho, corte))
		&& quedaSuficienteLibre(estructura, new Set(corte.tiles))
	));
}

/** Si, después del corte, ya no se llegaría hasta el que está hecho: los dos cortarían la misma parte. */
function quedaDelOtroLado(estructura: Estructura, alcanzables: Set<Tile>, hecho: Corte, { tiles, delOtroLado }: Corte): boolean {
	return hecho.tiles.flatMap((tile) => vecinosDe(estructura, tile)).every((vecino) => !alcanzables.has(vecino) || tiles.includes(vecino) || delOtroLado.has(vecino));
}
