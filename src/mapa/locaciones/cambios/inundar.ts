import EntidadFactory from '../../../entidades/EntidadFactory';
import RNG from '../../../utils/RNG/RNG';
import Mapa from '../../Mapa';
import Tile from '../../Tile';
import { alcanzablesDesde, DISTANCIA_LIBRE, distanciaALaSubida, Estructura, pasosQueCortan, quedaSuficienteLibre, vecinosDe } from '../estructura';

/** A cuántos pasos de un tile con aire está un tile de agua profunda, como máximo: un tramo tiene seis (VARE-7). */
export const MAXIMO_SIN_AIRE = 3;

/**
 * Inunda hasta esa `parte` de los pisos (VARE-7 de `specs/archivo/47-variantes-de-locaciones.md`): crece desde un paso al azar (sin ninguno, desde el
 * fondo) por los pisos vecinos. El borde queda en agua poco profunda y lo de adentro en agua profunda, con lugares con aire donde haga
 * falta. Si corta más de lo que permite VARB-1, deja un vado.
 */
export function inundar(estructura: Estructura, { parte }: { parte: number }): void {
	const pasos = pasosQueCortan(estructura);
	const origen = pasos.length ? RNG.getElementoRandom(pasos) : estructura.fondo;
	const mojados = new Set(crecer(estructura, origen, Math.floor(parte * estructura.pisos.length)));
	const profundos = zonaProfunda(estructura, mojados);
	while (!quedaSuficienteLibre(estructura, profundos)) {
		const vado = vadoMasCorto(estructura, profundos);
		if (!vado.length) break;
		vado.forEach((tile) => profundos.delete(tile));
	}
	const pocoProfunda = EntidadFactory.obtenerDefinicion('shallow_water');
	const profunda = EntidadFactory.obtenerDefinicion('deep_water');
	mojados.forEach((tile) => {
		tile.terreno = profundos.has(tile) ? profunda : pocoProfunda;
	});
}

/** Hasta `cantidad` pisos que se pueden mojar, del más cercano al más lejano del origen. Las puertas dejan pasar el agua, pero no cambian. */
function crecer(estructura: Estructura, origen: Tile, cantidad: number): Tile[] {
	const mojados: Tile[] = [];
	const vistos = new Set<Tile>([origen, estructura.subida]);
	const pendientes = [origen];
	for (let i = 0; i < pendientes.length && mojados.length < cantidad; i++) {
		const actual = pendientes[i];
		if (seMoja(actual)) mojados.push(actual);
		vecinosDe(estructura, actual).forEach((vecino) => {
			if (vistos.has(vecino)) return;
			vistos.add(vecino);
			pendientes.push(vecino);
		});
	}
	return mojados;
}

/** Un piso, sin fuego ni escalera: ni una puerta ni un rastrillo. */
function seMoja(tile: Tile): boolean {
	const { feature, terreno } = tile;
	return terreno.flags.has('PISO') && !tile.quema() && !feature?.flags.has('SUBIDA') && !feature?.flags.has('BAJADA');
}

/**
 * De los mojados, los que quedan en agua profunda: lejos de la subida, vacíos y rodeados de agua (entre lo seco y lo profundo siempre hay
 * agua poco profunda), salvo los que hacen falta para que ninguno quede a más de `MAXIMO_SIN_AIRE` pasos del aire.
 */
function zonaProfunda(estructura: Estructura, mojados: Set<Tile>): Set<Tile> {
	const profundos = new Set([...mojados].filter((tile) => (
		!tile.feature && !tile.items.length && !tile.actor
		&& distanciaALaSubida(estructura, tile) > DISTANCIA_LIBRE
		&& Mapa.obtenerTilesAdyacentes(tile.posicion).every((vecino) => mojados.has(vecino) || esPared(vecino))
	)));
	for (let lejano = elMasLejosDelAire(estructura, profundos); lejano; lejano = elMasLejosDelAire(estructura, profundos)) {
		profundos.delete(lejano);
	}
	return profundos;
}

/** Los tiles profundos del camino más corto desde lo que se alcanza hasta algo seco (o poco profundo) del otro lado. */
function vadoMasCorto(estructura: Estructura, profundos: ReadonlySet<Tile>): Tile[] {
	const alcanzados = alcanzablesDesde(estructura, profundos);
	const vieneDe = new Map<Tile, Tile | null>([...alcanzados].map((tile) => [tile, null]));
	const pendientes = [...alcanzados];
	for (const actual of pendientes) {
		if (!alcanzados.has(actual) && !profundos.has(actual)) {
			const camino: Tile[] = [];
			for (let tile = vieneDe.get(actual); tile; tile = vieneDe.get(tile)) camino.push(tile);
			return camino.filter((tile) => profundos.has(tile));
		}
		vecinosDe(estructura, actual).filter((vecino) => !vieneDe.has(vecino)).forEach((vecino) => {
			vieneDe.set(vecino, actual);
			pendientes.push(vecino);
		});
	}
	return [];
}

/** Ni un piso ni una puerta de ningún tipo. */
function esPared({ terreno }: Tile): boolean {
	return terreno.flags.has('INTRANSITABLE') && !terreno.abrir && !terreno.tranca && !terreno.cerradura;
}

/** El tile profundo que está a más pasos de uno con aire, si son más que `MAXIMO_SIN_AIRE`. */
function elMasLejosDelAire(estructura: Estructura, profundos: Set<Tile>): Tile | null {
	const vistos = new Set<Tile>();
	let frente = [...profundos].filter((tile) => vecinosDe(estructura, tile).some((vecino) => !profundos.has(vecino)));
	let pasos = 1;
	let ultimo: Tile | null = null;
	while (frente.length) {
		frente.forEach((tile) => vistos.add(tile));
		if (pasos > MAXIMO_SIN_AIRE) [ultimo] = frente;
		frente = [...new Set(frente.flatMap((tile) => vecinosDe(estructura, tile)))].filter((vecino) => profundos.has(vecino) && !vistos.has(vecino));
		pasos++;
	}
	return ultimo;
}
