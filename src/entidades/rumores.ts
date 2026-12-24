import { Locacion, locacionDeLaRegion, locacionEn } from '../mapa/locaciones/locaciones';
import { regionDe } from '../mapa/locaciones/regiones';
import { Peligro, peligroDelNivel } from '../mapa/nivelDelMundo';
import { obtenerGlobal } from '../mapa/Posicion';
import type Entidad from './Entidad';
import { anotarRumor, fueVisitada } from './mapaDelMundo/conocimiento';
import { aprenderLaVariante } from './mapaDelMundo/variantes';
import RNG from '../utils/RNG/RNG';

/**
 * Los rumores (spec `specs/archivo/32-aldeas-npc-y-comercio.md`, ALDI-2): lo que un NPC sabe de los alrededores, la opción `Any news?` de la
 * conversación. Sale de las locaciones (`locacionDeLaRegion`, que no usa el `RNG`), así que no se guarda nada.
 */

/** Hasta cuántas regiones alrededor de la suya se buscan locaciones. */
const REGIONES_DE_RUMORES = 3;
/** Menos de estos tiles es `not far`; menos de `UN_BUEN_TRECHO`, `a fair walk`; más, `far`. */
export const CERCA = 150;
export const UN_BUEN_TRECHO = 400;
/** La chance de que un NPC sepa de qué variante es una locación (VARI-1c de `specs/archivo/47-variantes-de-locaciones.md`). */
export const CHANCE_DE_SABER_LA_VARIANTE = 0.5;
/** El canal de `RNG.getAleatorioDePosicion` de lo que sabe cada NPC: independiente de los del mapa. */
const CANAL_DE_RUMORES = 10;

/** Lo que se dice del peligro de una locación con enemigos (NVU-2 de `specs/archivo/57-niveles-del-mundo.md`), después de `and that`. */
const DICHOS_DEL_PELIGRO: Readonly<Record<Peligro, string>> = {
	low: 'it\'s not very dangerous',
	moderate: 'it\'s dangerous',
	high: 'it\'s very dangerous',
	deadly: 'nobody comes back from it',
};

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
 * Si el NPC sabe de qué variante es la locación (VARI-1c): de una normal no hay nada que saber. Sale de quién es y de la región, sin
 * consumir el `RNG`: el mismo dice siempre lo mismo.
 */
export function sabeLaVariante(npc: Entidad, { region, variante }: Locacion): boolean {
	const { idInstancia = 0 } = npc as { idInstancia?: number };
	return !!variante && RNG.getAleatorioDePosicion(idInstancia, region.rx, region.ry, CANAL_DE_RUMORES) < CHANCE_DE_SABER_LA_VARIANTE;
}

/**
 * Lo que cuenta el actor (ALDI-2): `They say there's a flooded cave to the north, not far from here.` (o `a cave`, si no sabe cuál es);
 * si es de las que tienen enemigos (`faccion`), también qué tan peligrosa es, por su nivel: `..., and that it's dangerous.`; si su tipo tiene un `rumor`
 * en los datos (LPI-1 de `specs/archivo/62-locaciones-por-nivel.md`), con sus palabras y, al final, la pista para pasar su barrera (`Fire is the only thing it fears.`); sin locaciones cerca, `I haven't heard anything worth telling.`
 */
export function rumorPara(actor: Entidad): string {
	const locacion = locacionDelRumor(actor);
	if (!locacion) return 'I haven\'t heard anything worth telling.';
	const desde = obtenerGlobal(actor.posicion);
	const hacia = obtenerGlobal(locacion.centro);
	const { nombre } = sabeLaVariante(actor, locacion) ? locacion.variante : locacion.tipo;
	const lejos = textoDeLaDistancia(Math.hypot(hacia.x - desde.x, hacia.y - desde.y));
	const cuanto = lejos === 'far' ? 'far from here' : `${ lejos } from here`;
	const peligro = locacion.tipo.faccion ? `, and that ${ DICHOS_DEL_PELIGRO[peligroDelNivel(locacion.nivel)] }` : '';
	const { rumor } = locacion.tipo;
	const que = rumor?.dicho ?? `there's ${ /^[aeiou]/i.test(nombre) ? 'an' : 'a' } ${ nombre }`;
	return `They say ${ que } to the ${ nombreDeDireccion(desde, hacia) }, ${ cuanto }${ peligro }.${ rumor ? ` ${ rumor.pista }` : '' }`;
}

/** Lo que el oyente se lleva de un rumor (MAPC-3 de `specs/archivo/33-mapa-del-mundo.md`). */
export type RumorEscuchado = {
	texto: string,
	/** La locación de la que habla, si habla de una. */
	locacion: Locacion | null,
	/** Si el oyente no la conocía (ni de oídas ni visitada) o no sabía cuál era su variante: la anotó en su mapa. */
	nueva: boolean,
};

/**
 * El oyente le pregunta al NPC si hay novedades (`Any news?`): lo que cuenta (`rumorPara`) y, si habla de una locación, la
 * anota entre los rumores del oyente (MAPC-3 de `specs/archivo/33-mapa-del-mundo.md`). Si nombra su variante, el oyente la aprende.
 */
export function escucharRumor(oyente: Entidad, npc: Entidad): RumorEscuchado {
	const texto = rumorPara(npc);
	const locacion = locacionDelRumor(npc);
	if (!locacion) return { texto, locacion: null, nueva: false };
	const visitada = fueVisitada(oyente, locacion);
	const anotada = anotarRumor(oyente, locacion.region);
	const aprendida = sabeLaVariante(npc, locacion) && aprenderLaVariante(oyente, locacion.region);
	return { texto, locacion, nueva: (anotada && !visitada) || aprendida };
}
