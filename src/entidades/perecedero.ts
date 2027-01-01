import { mediaDelDia } from '../mapa/invierno';
import Mapa from '../mapa/Mapa';
import { temperaturaDelSubsuelo } from '../mapa/meteorologia/meteorologia';
import { obtenerGlobal, obtenerLocal, PosicionLocal } from '../mapa/Posicion';
import { finDelDiaDeJuego } from '../utils/tiempo/calendario';
import { Tiempo } from '../utils/tiempo/Tiempo';
import type Entidad from './Entidad';
import type Item from './Item';

/**
 * Lo que se pudre (spec `specs/archivo/55-agricultura-y-conservacion.md`, punto 1). Un item perecedero guarda cuánto se pudrió
 * (`podredumbre`, en segundos a temperatura normal) y hasta cuándo se contó (`revisadoEn`): al leerlo se suma lo que pasó desde
 * entonces, día por día, según la temperatura media de cada día en el lugar donde está y lo que conserva su contenedor. Nada corre
 * mientras nadie lo mira: lo de un chunk descargado se pone al día al volver. Sin el `RNG`.
 *
 * El lugar lo saben los que tienen items: el tile y el inventario lo dicen al recibirlos (`ubicar`). Uno que no está en ningún lado
 * (recién creado) se pudre a temperatura normal.
 */

/** Cuánto se pudre según la temperatura media del día (PUD-2): el factor vale desde esos grados. Más abajo del primero, se congela. */
export const FACTORES_DE_TEMPERATURA: readonly { desde: number, factor: number }[] = Object.freeze([
	{ desde: 0, factor: 0.25 },
	{ desde: 5, factor: 0.5 },
	{ desde: 15, factor: 1 },
	{ desde: 25, factor: 1.5 },
]);

/** Cuánto tarda en descongelarse, en ms de juego (PUD-2): arriba de 0 °C o al lado de una feature con calor. */
export const DESCONGELAR = 3_600_000;

/** Cada cuánto se pone al día lo que lleva un actor que se mueve, en ms de juego: el lugar que cuenta es el de donde está al revisarlo. */
const REVISION_DE_LO_QUE_LLEVA = 600_000;

/** Los decimales que se pierden al sumar muchos ratos no cambian el momento en que se pudre. */
const MARGEN = 1e-6;

/** Dónde está un item: la posición (sin ella, a temperatura normal) y lo que multiplica su contenedor (la despensa, 0,5). */
export type LugarDeItem = { posicion?: PosicionLocal | null, conservacion?: number };

/** Cómo saber dónde está ahora: el lugar de lo que lleva un actor cambia con él. */
type DondeEsta = () => LugarDeItem;

/** Dónde está cada item. No se guarda: se deduce de quién lo tiene. */
const lugares = new WeakMap<Item, DondeEsta>();

/** Una temperatura con factor 1: la de lo que no está en ningún lado. */
const TEMPERATURA_NORMAL = 20;

const SIN_LUGAR: LugarDeItem = Object.freeze({});

/** Lo que multiplica la temperatura (PUD-1): 0 bajo cero (se congela). */
export function factorDeTemperatura(media: number): number {
	let factor = 0;
	FACTORES_DE_TEMPERATURA.forEach((tramo) => {
		if (media >= tramo.desde) factor = tramo.factor;
	});
	return factor;
}

/** El lugar donde está el item: el que dijo quien lo tiene. */
export function lugarDe(item: Item): LugarDeItem {
	return lugares.get(item)?.() ?? SIN_LUGAR;
}

/**
 * El item cambia de lugar: cuenta el tiempo en el que estaba y, desde ahora, en el nuevo (`null`: en ninguno). Si no estaba en ninguno
 * (recién creado o cargado), todo lo que no se contó pasó en el nuevo. Uno que no se pudre no tiene lugar.
 */
export function ubicar(item: Item, lugar: DondeEsta | null): void {
	if (item.perecedero === undefined) return;
	if (lugares.has(item)) revisar(item);
	if (lugar) {
		lugares.set(item, lugar);
	} else {
		lugares.delete(item);
	}
}

/** El lugar de lo que lleva un actor: donde está él. */
export function lugarDelActor(actor: Entidad): DondeEsta {
	return () => ({ posicion: actor.posicion });
}

/**
 * Suma lo que se pudrió desde `revisadoEn` (PUD-1): el tiempo de cada día, por el factor de su temperatura media en el lugar y por la
 * `conservacion` del contenedor. Un día bajo 0 °C lo congela y no lo pudre; al subir (o al lado del calor), primero se descongela. Hasta
 * `ahora`: un momento anterior, para lo que se calcula por fecha.
 */
export function revisar(item: Item, lugar = lugarDe(item), ahora = Tiempo.obtenerTranscurrido()): void {
	if (item.revisadoEn === undefined || ahora <= item.revisadoEn) return;
	let momento = item.revisadoEn;
	item.revisadoEn = ahora;
	// Bajo tierra (y sin lugar) la temperatura no cambia: de una vez.
	const cambia = !!lugar.posicion && lugar.posicion.cz === 0;
	const conCalor = cambia && hayCalorAlLado(lugar.posicion);
	while (momento < ahora) {
		// Lo podrido no se pudre más.
		if (estaPodrido(item)) return;
		const fin = cambia ? Math.min(ahora, finDelDiaDeJuego(momento)) : ahora;
		pasarElRato(item, fin - momento, temperaturaDelLugar(lugar, momento), conCalor, lugar.conservacion ?? 1);
		momento = fin;
	}
}

/** Si ya se pudrió, con lo contado hasta `revisadoEn`. */
function estaPodrido(item: Item): boolean {
	return item.podredumbre >= item.perecedero - MARGEN;
}

function pasarElRato(item: Item, milisegundos: number, media: number, conCalor: boolean, conservacion: number): void {
	// Los peces de una nasa siguen vivos: ni se pudren ni se congelan (NAS-2 de `specs/archivo/67-pesca-y-botes.md`).
	if (conservacion === 0) return;
	if (media < 0 && !conCalor) {
		item.porDescongelar = DESCONGELAR;
		return;
	}
	const descongelando = Math.min(milisegundos, item.porDescongelar ?? 0);
	if (item.porDescongelar !== undefined) {
		item.porDescongelar -= descongelando;
		if (item.porDescongelar <= 0) item.porDescongelar = undefined;
	}
	// Al lado del fuego no hace menos de 0 °C (que el calor lo pudra más rápido está fuera de alcance).
	item.podredumbre += ((milisegundos - descongelando) / 1000) * factorDeTemperatura(Math.max(0, media)) * conservacion;
}

/** La temperatura media del día en el lugar; sin posición, una normal. */
function temperaturaDelLugar({ posicion }: LugarDeItem, momento: number): number {
	if (!posicion) return TEMPERATURA_NORMAL;
	return posicion.cz === 0 ? mediaDelDia(posicion, momento) : temperaturaDelSubsuelo(posicion);
}

/** Si hay algo con calor (la fogata, el magma) en el tile o al lado. No carga chunks. */
function hayCalorAlLado(posicion: PosicionLocal): boolean {
	return tilesAlrededor(posicion).some((otra) => {
		const { feature, terreno } = Mapa.obtenerTile(otra);
		return !!feature?.calor || !!terreno?.calor;
	});
}

function tilesAlrededor(posicion: PosicionLocal): PosicionLocal[] {
	const { x, y, z } = obtenerGlobal(posicion);
	const posiciones: PosicionLocal[] = [];
	for (let dx = -1; dx <= 1; dx++) {
		for (let dy = -1; dy <= 1; dy++) {
			const otra = obtenerLocal({ x: x + dx, y: y + dy, z });
			if (Mapa.existeChunk(otra)) posiciones.push(otra);
		}
	}
	return posiciones;
}

/**
 * Cuenta el tiempo de los items del tile y de los de al lado antes de que se prenda o se apague un calor: hasta ahora pasó con lo que
 * había. Lo llama el tile al cambiar de feature.
 */
export function revisarAlrededor(posicion: PosicionLocal): void {
	tilesAlrededor(posicion).forEach((otra) => Mapa.obtenerTile(otra).items.forEach((item) => revisar(item)));
}

/** Pone al día lo que lleva el actor, cada `REVISION_DE_LO_QUE_LLEVA`: lo llama el `EventManager` al terminar su turno. */
export function revisarLoQueLleva(actor: Entidad): void {
	const ahora = Tiempo.obtenerTranscurrido();
	actor.inventarioComp?.items.forEach((item) => {
		if (item.revisadoEn !== undefined && ahora - item.revisadoEn >= REVISION_DE_LO_QUE_LLEVA) revisar(item);
	});
}

/** Si se pudrió (PUD-1). Uno que no es perecedero, nunca. */
export function podrido(item: Item): boolean {
	if (item.perecedero === undefined) return false;
	revisar(item);
	return estaPodrido(item);
}

/** Si ya estaba podrido en ese momento (el forraje de un corral, COR-6 de `specs/archivo/68-domar-y-criar.md`). */
export function podridoEn(item: Item, momento: number): boolean {
	if (item.perecedero === undefined) return false;
	revisar(item, lugarDe(item), momento);
	return estaPodrido(item);
}

/** Si está congelado (PUD-2): no se pudre ni se come. Lo podrido ya no cuenta. */
export function congelado(item: Item): boolean {
	if (item.perecedero === undefined) return false;
	revisar(item);
	return item.porDescongelar !== undefined && !estaPodrido(item);
}

/** Cuánto se pudre ahora por segundo de juego donde está: 1 a temperatura normal, 0 congelado. */
export function ritmoDePudrirse(item: Item): number {
	if (congelado(item)) return 0;
	const lugar = lugarDe(item);
	const media = temperaturaDelLugar(lugar, Tiempo.obtenerTranscurrido());
	const conCalor = media < 0 && !!lugar.posicion && hayCalorAlLado(lugar.posicion);
	return factorDeTemperatura(conCalor ? 0 : media) * (lugar.conservacion ?? 1);
}

/**
 * Los ms de juego que le faltan para pudrirse al ritmo de ahora (0 si ya está podrido; `Infinity` si acá no se pudre), o `undefined` si
 * no es perecedero.
 */
export function restanteParaPudrirse(item: Item): number | undefined {
	if (item.perecedero === undefined) return undefined;
	if (podrido(item)) return 0;
	const ritmo = ritmoDePudrirse(item);
	return ritmo > 0 ? Math.round((item.perecedero - item.podredumbre) * 1000 / ritmo) : Infinity;
}
