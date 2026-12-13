import { Locacion, locacionDeLaRegion, locacionEn } from '../mapa/locaciones/locaciones';
import { regionDe } from '../mapa/locaciones/regiones';
import { obtenerGlobal } from '../mapa/Posicion';
import type Entidad from './Entidad';
import { anotarRumor, fueVisitada } from './mapaDelMundo/conocimiento';

/**
 * Los rumores (spec `specs/archivo/aldeas-npc-y-comercio.md`, ALDI-2): lo que un NPC sabe de los alrededores, la opción `Any news?` de la
 * conversación. Sale de las locaciones (`locacionDeLaRegion`, que no usa el `RNG`), así que no se guarda nada.
 */

/** Hasta cuántas regiones alrededor de la suya se buscan locaciones. */
const REGIONES_DE_RUMORES = 3;
/** Menos de estos tiles es `not far`; menos de `UN_BUEN_TRECHO`, `a fair walk`; más, `far`. */
export const CERCA = 150;
export const UN_BUEN_TRECHO = 400;

/** Los nombres de las ocho direcciones, desde el este y en sentido antihorario (el norte es `y` negativo). */
const DIRECCIONES = ['east', 'northeast', 'north', 'northwest', 'west', 'southwest', 'south', 'southeast'];

/** La locación de la que habla el actor: la más cercana de la superficie, que no sea en la que está, o `null`. */
export function locacionDelRumor(actor: Entidad): Locacion | null {
	if (!actor.posicion) return null;
	const region = regionDe(actor.posicion);
	const aqui = locacionEn(actor.posicion);
	const { x, y } = obtenerGlobal(actor.posicion);
	let mejor: Locacion | null = null;
	let distanciaMejor = Infinity;
	for (let rx = region.rx - REGIONES_DE_RUMORES; rx <= region.rx + REGIONES_DE_RUMORES; rx++) {
		for (let ry = region.ry - REGIONES_DE_RUMORES; ry <= region.ry + REGIONES_DE_RUMORES; ry++) {
			const locacion = locacionDeLaRegion({ rx, ry });
			if (!locacion || (aqui && locacion.region.rx === aqui.region.rx && locacion.region.ry === aqui.region.ry)) continue;
			const centro = obtenerGlobal(locacion.centro);
			const distancia = Math.hypot(centro.x - x, centro.y - y);
			if (distancia < distanciaMejor) {
				mejor = locacion;
				distanciaMejor = distancia;
			}
		}
	}
	return mejor;
}

/** La dirección de `hacia` vista desde `desde` (en coordenadas globales): `northeast`. */
export function nombreDeDireccion(desde: { x: number, y: number }, hacia: { x: number, y: number }): string {
	const angulo = Math.atan2(desde.y - hacia.y, hacia.x - desde.x);
	const octavo = Math.round(angulo / (Math.PI / 4));
	return DIRECCIONES[(octavo + 8) % 8];
}

/** Qué tan lejos queda: `not far`, `a fair walk` o `far`. */
export function textoDeLaDistancia(tiles: number): string {
	if (tiles < CERCA) return 'not far';
	if (tiles < UN_BUEN_TRECHO) return 'a fair walk';
	return 'far';
}

/**
 * Lo que cuenta el actor (ALDI-2): `They say there's a goblin cave to the north, not far from here.`; sin locaciones cerca,
 * `I haven't heard anything worth telling.`
 */
export function rumorPara(actor: Entidad): string {
	const locacion = locacionDelRumor(actor);
	if (!locacion) return 'I haven\'t heard anything worth telling.';
	const desde = obtenerGlobal(actor.posicion);
	const hacia = obtenerGlobal(locacion.centro);
	const nombre = locacion.tipo.nombre;
	const articulo = /^[aeiou]/i.test(nombre) ? 'an' : 'a';
	const lejos = textoDeLaDistancia(Math.hypot(hacia.x - desde.x, hacia.y - desde.y));
	const cuanto = lejos === 'far' ? 'far from here' : `${ lejos } from here`;
	return `They say there's ${ articulo } ${ nombre } to the ${ nombreDeDireccion(desde, hacia) }, ${ cuanto }.`;
}

/** Lo que el oyente se lleva de un rumor (MAPC-3 de `specs/archivo/mapa-del-mundo.md`). */
export type RumorEscuchado = {
	texto: string,
	/** La locación de la que habla, si habla de una. */
	locacion: Locacion | null,
	/** Si el oyente no la conocía (ni de oídas ni visitada): la anotó en su mapa. */
	nueva: boolean,
};

/**
 * El oyente le pregunta al NPC si hay novedades (`Any news?`): lo que cuenta (`rumorPara`) y, si habla de una locación, la
 * anota entre los rumores del oyente (MAPC-3 de `specs/archivo/mapa-del-mundo.md`).
 */
export function escucharRumor(oyente: Entidad, npc: Entidad): RumorEscuchado {
	const texto = rumorPara(npc);
	const locacion = locacionDelRumor(npc);
	if (!locacion) return { texto, locacion: null, nueva: false };
	const visitada = fueVisitada(oyente, locacion);
	const anotada = anotarRumor(oyente, locacion.region);
	return { texto, locacion, nueva: anotada && !visitada };
}
