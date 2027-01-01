import type { PezDelBioma } from '../datos/esquemas/biomas';
import { tipoDeTiempoEn } from '../mapa/meteorologia/meteorologia';
import { especiesEn, esAgua, esAguaProfunda, parteQueQueda, peces, poblacionEntera, sacarPez } from '../mapa/pesca/pesca';
import { distanciaEntre } from '../mapa/Posicion';
import type Tile from '../mapa/Tile';
import type { IdEntidad } from '../types/types';
import { Eventos } from '../utils/eventos/Eventos';
import { hayLineaDeVision } from '../utils/FOV/lineaDeVision';
import { porPeso } from '../utils/porPeso';
import RNG from '../utils/RNG/RNG';
import { esElCrepusculo } from '../utils/tiempo/calendario';
import Definiciones from './Definiciones';
import { gastar } from './desgaste';
import type Entidad from './Entidad';
import EntidadFactory from './EntidadFactory';
import { herramientaPara } from './herramientas';
import { quitarDelInventario } from './inventario';
import type Item from './Item';
import { entregar } from './recoleccion';
import { Stats } from './stats/stats';
import { boteDe } from './transitabilidad';

/**
 * Pescar con la caña (spec `specs/archivo/67-pesca-y-botes.md`, punto 2): si se puede, con qué chance pica y lo que pasa cuando pica. El tiempo lo
 * pasa la actividad `pescar` (`actividades/pescar.ts`); los peces de cada agua están en `mapa/pesca/pesca.ts`. El azar es del `RNG`.
 */

/** Cada cuántos minutos de juego hay una tirada. */
export const MINUTOS_POR_INTENTO = 10;
/** La chance de cada intento, en %, sin skill ni carnada y con todos los peces. */
export const CHANCE_DE_PESCAR = 15;
/** La chance nunca es menor ni mayor que estas, en %. */
export const CHANCE_MINIMA = 2;
export const CHANCE_MAXIMA = 80;
/** Lo que suma pescar cuando amanece o anochece, lo que resta una tormenta y lo que suma hacerlo desde un bote, en %. */
export const CHANCE_DEL_CREPUSCULO = 10;
export const CHANCE_DE_LA_TORMENTA = -10;
export const CHANCE_DEL_BOTE = 10;
/** Con pocos peces, la chance se multiplica por la parte que queda, pero no por menos de esto. */
export const PARTE_MINIMA = 0.25;
/** Hasta cuántos tiles llega la línea. */
export const ALCANCE_DE_LA_CAÑA = 2;
/** Cuántos intentos sin suerte dura una carnada en el anzuelo. */
export const INTENTOS_POR_CARNADA = 3;

export const SIN_CAÑA = 'You need a fishing rod.';
export const HELADA = 'The water is frozen. Dig a hole.';
export const SE_FUERON = 'The fish have left for deeper water. Try a frozen lake.';
export const NADA_PICA = 'Nothing bites here. Give it some days.';
const SIN_AGUA = 'There\'s no water there.';
const SIN_PECES = 'There are no fish in this water.';

/** El anzuelo: la carnada que tiene (su id) y cuántos intentos lleva. Estado de la actividad. */
export type Anzuelo = { carnada?: string; intentos?: number };

/** La caña con la que pescaría el actor, o `null`. */
export function cañaDe(actor: Entidad): Item | null {
	return herramientaPara(actor, 'PESCAR', 1);
}

/** Si desde donde está, el actor pesca en lo profundo: el agua del tile lo es (también bajo el hielo, HIE-4) o está en un bote (BOT-4). */
function pescaEnLoProfundo(actor: Entidad, tile: Tile): boolean {
	return !!boteDe(actor) || esAguaProfunda(tile);
}

/** Los peces que le pueden picar ahora al actor en ese tile. */
export function pecesQuePican(actor: Entidad, tile: Tile): PezDelBioma[] {
	return especiesEn(tile, undefined, pescaEnLoProfundo(actor, tile));
}

/** Por qué el actor no puede pescar en el agua de ese tile (PSC-5), o `undefined` si puede. */
export function motivoParaNoPescar(actor: Entidad, tile: Tile): string | undefined {
	if (actor.montando) return 'Dismount first.';
	if (!cañaDe(actor)) return SIN_CAÑA;
	if (!esAgua(tile)) return SIN_AGUA;
	if (!actor.posicion || distanciaEntre(actor.posicion, tile.posicion) > ALCANCE_DE_LA_CAÑA) return 'It\'s too far away.';
	if (!hayLineaDeVision(actor.posicion, tile.posicion)) return 'Something is in the way.';
	if (poblacionEntera(tile.posicion) === 0) return SIN_PECES;
	if (!pecesQuePican(actor, tile).length) return SE_FUERON;
	if (tile.terrenoEfectivo.flags.has('HIELO') && !tile.feature?.hoyo) return HELADA;
	return peces(tile.posicion) > 0 ? undefined : NADA_PICA;
}

/**
 * La mejor carnada que lleva el actor para los que pican ahora (PSC-3): la que más suma y, a igual suma, la más barata. Una que es para un
 * solo pez sirve si ese pez pica.
 */
export function carnadaPara(actor: Entidad, especies: readonly PezDelBioma[]): Item | null {
	let mejor: Item | null = null;
	actor.inventarioComp?.items.forEach((item) => {
		const { cebo } = item;
		if (!cebo || !sirveLaCarnada(item.id, especies)) return;
		const diferencia = cebo.suma - (mejor?.cebo.suma ?? 0);
		if (diferencia > 0 || (diferencia === 0 && (item.definicion.valor ?? 0) < (mejor.definicion.valor ?? 0))) mejor = item;
	});
	return mejor;
}

function sirveLaCarnada(id: string, especies: readonly PezDelBioma[]): boolean {
	const { cebo } = Definiciones.obtener(id);
	return !!cebo && (cebo.para === undefined || especies.some((especie) => especie.id === cebo.para));
}

/** Pone en el anzuelo la mejor carnada que lleva el actor, si no tiene una: la gasta en ese momento. */
export function encarnar(actor: Entidad, tile: Tile, anzuelo: Anzuelo): void {
	if (anzuelo.carnada !== undefined) return;
	const item = carnadaPara(actor, pecesQuePican(actor, tile));
	if (!item) return;
	anzuelo.carnada = item.id;
	anzuelo.intentos = 0;
	quitarDelInventario(actor, item, 1);
}

/** Lo que hace a la chance, en %: `todos`, la de que pique cualquiera; `total`, contando la carnada que es para un solo pez. */
type Chances = { todos: number; total: number };

function chances(actor: Entidad, tile: Tile, carnada?: string): Chances {
	const sirve = carnada !== undefined && sirveLaCarnada(carnada, pecesQuePican(actor, tile));
	const cebo = sirve ? Definiciones.obtener(carnada).cebo : undefined;
	const bajoTierra = tile.posicion.cz > 0;
	const base = CHANCE_DE_PESCAR + Stats.valor(actor, 'pesca')
		+ (!bajoTierra && esElCrepusculo() ? CHANCE_DEL_CREPUSCULO : 0)
		+ (tipoDeTiempoEn(tile.posicion)?.id === 'tormenta' ? CHANCE_DE_LA_TORMENTA : 0)
		+ (boteDe(actor) ? CHANCE_DEL_BOTE : 0);
	const parte = Math.max(PARTE_MINIMA, parteQueQueda(tile.posicion));
	const enPorcentaje = (suma: number): number => Math.min(CHANCE_MAXIMA, Math.max(CHANCE_MINIMA, suma * parte));
	return {
		todos: enPorcentaje(base + (cebo && cebo.para === undefined ? cebo.suma : 0)),
		total: enPorcentaje(base + (cebo?.suma ?? 0)),
	};
}

/**
 * La chance, en %, de que pique en cada intento en ese tile (PSC-4), con esa carnada en el anzuelo (sin ella, la que pondría el actor). La
 * estación no la cambia.
 */
export function chanceDePescar(actor: Entidad, tile: Tile, carnada = carnadaPara(actor, pecesQuePican(actor, tile))?.id): number {
	return chances(actor, tile, carnada).total;
}

/** La chance en palabras (PEI-3): `about 1 in 4 every 10 minutes`. */
export function textoDeLaChance(chance: number): string {
	return `about 1 in ${ Math.max(1, Math.round(100 / chance)) } every ${ MINUTOS_POR_INTENTO } minutes`;
}

/**
 * Un intento (PSC-4): si pica, saca un pez de la zona, se lo da al actor (o queda en su tile, si no lo puede cargar), gasta la caña y avisa. Lo
 * que suma una carnada para un solo pez saca solo a ese. Devuelve el pez, o `null`.
 */
export function intentar(actor: Entidad, tile: Tile, anzuelo: Anzuelo): Item | null {
	const { carnada } = anzuelo;
	const especies = pecesQuePican(actor, tile);
	const { todos, total } = chances(actor, tile, carnada);
	const tirada = RNG.getRandom() * 100;
	if (tirada >= total || !especies.length || !sacarPez(tile.posicion)) {
		gastarCarnada(anzuelo);
		return null;
	}
	const id = tirada < todos ? porPeso(especies, RNG.getRandom()).id : Definiciones.obtener(carnada).cebo.para;
	const pez = EntidadFactory.crearItem(id as IdEntidad);
	const caña = cañaDe(actor);
	const { enElSuelo } = entregar(actor, [pez]);
	delete anzuelo.carnada;
	delete anzuelo.intentos;
	Eventos.emitir('pescar', { actor, tile, pez, enElSuelo: enElSuelo.length > 0 });
	if (caña) gastar(caña, actor);
	return pez;
}

/** Un intento sin suerte: a los `INTENTOS_POR_CARNADA`, el anzuelo queda pelado. */
function gastarCarnada(anzuelo: Anzuelo): void {
	if (anzuelo.carnada === undefined) return;
	anzuelo.intentos = (anzuelo.intentos ?? 0) + 1;
	if (anzuelo.intentos < INTENTOS_POR_CARNADA) return;
	delete anzuelo.carnada;
	delete anzuelo.intentos;
}

/** Cuántos peces quedan, para el jugador (PEI-4). */
export function comoEstaLaPesca(tile: Tile): 'plenty' | 'some' | 'few' | 'none' {
	const parte = parteQueQueda(tile.posicion);
	if (parte <= 0) return 'none';
	if (parte > 2 / 3) return 'plenty';
	return parte > 1 / 3 ? 'some' : 'few';
}
