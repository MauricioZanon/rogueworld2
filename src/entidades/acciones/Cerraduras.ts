import { distanciaEntre } from '../../mapa/Posicion';
import Tile from '../../mapa/Tile';
import { IdEntidad } from '../../types/types';
import { Eventos } from '../../utils/eventos/Eventos';
import { refrescarVisionDelJugador } from '../../utils/FOV/FOV';
import RNG from '../../utils/RNG/RNG';
import { Cualidad } from '../cualidades';
import Definiciones from '../Definiciones';
import type Entidad from '../Entidad';
import EntidadFactory from '../EntidadFactory';
import { ejemploDeHerramienta, herramientaPara, motivoSinHerramienta, nivelDeCualidad } from '../herramientas';
import { quitarDelInventario } from '../inventario';
import { hacerRuido } from '../ruido';
import { IDS_SKILLS } from '../skills/RegistroDeSkills';
import { Skills } from '../skills/Skills';
import { Stats } from '../stats/stats';
import { CerraduraDelTile, cerraduraDe, itemQueLleva, llaveDe } from './puertas';

/**
 * Las cerraduras (spec `specs/archivo/20-cerraduras-y-barreras.md`, punto 2): abrirlas y cerrarlas con su llave, y forzarlas con una ganzúa
 * (queda intacta) o con una pata de cabra (se rompe, y hace ruido). Forzar es la actividad `forzar`
 * (`actividades/forzar.ts`), que reintenta sola; acá está cada intento.
 */

/** Con qué se fuerza una cerradura. */
export type MetodoDeForzar = 'ganzua' | 'palanca';

/** Lo que dura cada intento, en ms. */
export const TIEMPO_CON_GANZUA = 30000;
export const TIEMPO_CON_PALANCA = 10000;
/** La chance de romper una ganzúa al fallar un intento. */
export const CHANCE_DE_ROMPER_LA_GANZUA = 0.25;
/** Hasta dónde se oye cada intento con la pata de cabra. */
export const RADIO_DEL_RUIDO_DE_PALANCA = 10;
/** La chance con la pata de cabra con `STR` 10, en %; cada punto de `STR` suma (o resta) `CHANCE_POR_STR`. */
export const CHANCE_CON_PALANCA_BASE = 50;
export const CHANCE_POR_STR = 5;
/** Cuánto suma a la chance cada nivel de la herramienta después del primero, en %. */
export const CHANCE_POR_NIVEL_DE_HERRAMIENTA = 10;
/** La chance nunca baja ni sube de estos valores, en %. */
export const CHANCE_MINIMA = 5;
export const CHANCE_MAXIMA = 95;
/** Lo que practica `lockpicking` cada intento con una ganzúa, y si lo logra. */
export const PRACTICA_POR_INTENTO = 1;
export const PRACTICA_AL_LOGRARLO = 3;

/** La cualidad de herramienta de cada método. */
export const CUALIDAD_DEL_METODO: Record<MetodoDeForzar, Cualidad> = { ganzua: 'GANZUA', palanca: 'HACER_PALANCA' };

const LEJOS = 'It\'s too far away.';

/**
 * Abre la cerradura del tile con la llave que lleva el actor (CER-2): la de una puerta queda en `cerradura.queda`, una
 * puerta cerrada común; la de un cofre, en un cofre que se abre (CTC-1 de `specs/archivo/24-contenedores.md`). Cuesta un turno.
 * Devuelve `false` (no consume el turno) si no puede.
 */
export function abrirConLlave(actor: Entidad, tile: Tile): boolean {
	if (motivoParaNoAbrirConLlave(actor, tile)) return false;
	const llave = llaveDe(actor, tile);
	const cerradura = cerraduraDe(tile);
	transformar(actor, tile, cerradura, cerradura.cerradura.queda);
	Eventos.emitir('abrirConLlave', { actor, tile, llave, parte: cerradura.parte });
	return true;
}

/**
 * Lo que tiene la cerradura del tile, para los textos: `door` o el nombre del cofre (`wooden chest`). `null` sin cerradura.
 */
export function queTieneLaCerradura(tile: Tile): string | null {
	const cerradura = cerraduraDe(tile);
	if (!cerradura) return null;
	return cerradura.parte === 'feature' ? cerradura.definicion.nombreComp?.nombre ?? cerradura.definicion.id : 'door';
}

/**
 * Por qué no puede abrir la cerradura (CER-2), o `undefined`: al lado (un cofre, también en el propio tile), con
 * `ABRE_PUERTAS` y con la llave. Sin la llave, dice con qué más se abre (`It's locked. You need its key, or something to
 * force it open, like a lockpick or a crowbar.`); si no tiene llave (CTD-3 de `specs/archivo/24-contenedores.md`), que solo se fuerza.
 */
export function motivoParaNoAbrirConLlave(actor: Entidad, tile: Tile): string | undefined {
	const cerradura = cerraduraDe(tile);
	if (!cerradura) return 'There\'s no lock there.';
	if (!alAlcance(actor, tile, cerradura)) return LEJOS;
	if (!actor.flags.has('ABRE_PUERTAS')) return 'You can\'t open doors.';
	if (!cerradura.cerradura.llave) return `It's locked and has no key: you need something to force it open${ ejemplosParaForzar() }.`;
	if (!llaveDe(actor, tile)) return `It's locked. You need its key, or something to force it open${ ejemplosParaForzar() }.`;
	return undefined;
}

/** `, like a lockpick or a crowbar`: las herramientas de los datos que sirven para forzar, si hay. */
function ejemplosParaForzar(): string {
	const ejemplos = (['ganzua', 'palanca'] as const)
		.map((metodo) => ejemploDeHerramienta(CUALIDAD_DEL_METODO[metodo], 1))
		.filter((ejemplo): ejemplo is string => !!ejemplo);
	return ejemplos.length ? `, like ${ ejemplos.join(' or ') }` : '';
}

/** La llave que pide cerrar con llave la puerta del tile (la de su `cerrarConLlave`), o `null` si no se cierra con llave. */
export function llaveParaCerrar(tile: Tile): string | null {
	const conLlave = tile.terreno?.cerrarConLlave;
	return conLlave ? Definiciones.obtener(conLlave).cerradura.llave ?? null : null;
}

/** Cierra con llave la puerta cerrada del tile (CER-3): queda en `cerrarConLlave`. Cuesta un turno. */
export function cerrarConLlave(actor: Entidad, tile: Tile): boolean {
	if (motivoParaNoCerrarConLlave(actor, tile)) return false;
	const llave = itemQueLleva(actor, llaveParaCerrar(tile));
	transformar(actor, tile, { parte: 'terreno', definicion: tile.terreno, cerradura: null }, tile.terreno.cerrarConLlave);
	Eventos.emitir('cerrarConLlave', { actor, tile, llave });
	return true;
}

/** Por qué no puede cerrarla con llave (CER-3), o `undefined`. Sin la llave, la nombra (`You need the mausoleum key.`). */
export function motivoParaNoCerrarConLlave(actor: Entidad, tile: Tile): string | undefined {
	const llave = llaveParaCerrar(tile);
	if (!llave) return 'That door has no lock.';
	if (!alLado(actor, tile)) return LEJOS;
	if (!actor.flags.has('ABRE_PUERTAS')) return 'You can\'t open doors.';
	if (!itemQueLleva(actor, llave)) return `You need the ${ Definiciones.obtener(llave).nombreComp.nombre }.`;
	return undefined;
}

/**
 * Por qué no puede forzar la cerradura del tile con ese método (CER-5), o `undefined`: en el propio tile o al lado, una
 * cerradura sin nadie en el medio, y la herramienta (`You need something to pick the lock with, like a lockpick.`).
 */
export function motivoParaNoForzar(actor: Entidad, tile: Tile, metodo: MetodoDeForzar): string | undefined {
	if (!cerraduraDe(tile)) return 'There\'s no lock there.';
	if (!actor.posicion || distanciaEntre(actor.posicion, tile.posicion) > 1) return LEJOS;
	if (tile.actor && tile.actor !== actor) return `The ${ tile.actor.nombreComp?.nombre ?? tile.actor.id } is in the way.`;
	return motivoSinHerramienta(actor, CUALIDAD_DEL_METODO[metodo], 1);
}

/**
 * La chance de forzar la cerradura del tile en un intento, de 0 a 1 (CER-4): con la ganzúa, `forzarCerraduras`; con la
 * pata de cabra, `50 + 5 × (STR − 10)`; más 10 por nivel de la herramienta después del primero, menos la dificultad,
 * entre 5 % y 95 %.
 */
export function chanceDeForzar(actor: Entidad, tile: Tile, metodo: MetodoDeForzar): number {
	const base = metodo === 'ganzua'
		? Stats.valor(actor, 'forzarCerraduras')
		: CHANCE_CON_PALANCA_BASE + (CHANCE_POR_STR * (Stats.valor(actor, 'STR') - 10));
	const porLaHerramienta = CHANCE_POR_NIVEL_DE_HERRAMIENTA * Math.max(0, nivelDeCualidad(actor, CUALIDAD_DEL_METODO[metodo]) - 1);
	const porcentaje = base + porLaHerramienta - (cerraduraDe(tile)?.cerradura.dificultad ?? 0);
	return Math.min(CHANCE_MAXIMA, Math.max(CHANCE_MINIMA, porcentaje)) / 100;
}

/**
 * Un intento de forzarla, al terminar su tiempo (CER-4): tira la chance con el `RNG`; si la logra, la puerta queda en
 * `cerradura.queda` (ganzúa) o `cerradura.rota` (pata de cabra). Si falla con la ganzúa, una tirada más puede romperla.
 * Con la ganzúa practica `lockpicking`; con la pata de cabra hace ruido. Emite `forzar` y devuelve si la logró. No mira
 * los motivos: eso lo hace la actividad.
 */
export function intentarForzar(actor: Entidad, tile: Tile, metodo: MetodoDeForzar): boolean {
	const delTile = cerraduraDe(tile);
	const { cerradura, parte } = delTile;
	const exito = RNG.getRandom() < chanceDeForzar(actor, tile, metodo);
	let rompioLaGanzua = false;
	if (exito) {
		transformar(actor, tile, delTile, metodo === 'ganzua' ? cerradura.queda : cerradura.rota ?? cerradura.queda);
	} else if (metodo === 'ganzua' && RNG.getRandom() < CHANCE_DE_ROMPER_LA_GANZUA) {
		const ganzua = herramientaPara(actor, 'GANZUA', 1);
		rompioLaGanzua = !!ganzua && !!quitarDelInventario(actor, ganzua, 1);
	}
	Eventos.emitir('forzar', { actor, tile, metodo, exito, rompioLaGanzua, parte });
	if (metodo === 'ganzua') {
		Skills.practicar(actor, IDS_SKILLS.cerrajeria, exito ? PRACTICA_AL_LOGRARLO : PRACTICA_POR_INTENTO);
	} else {
		hacerRuido(tile, RADIO_DEL_RUIDO_DE_PALANCA, actor);
	}
	return exito;
}

function alLado(actor: Entidad, tile: Tile): boolean {
	return !!actor.posicion && distanciaEntre(actor.posicion, tile.posicion) === 1;
}

/** Una puerta se abre desde al lado; un cofre, también desde su tile. */
function alAlcance(actor: Entidad, tile: Tile, { parte }: CerraduraDelTile): boolean {
	if (parte === 'terreno') return alLado(actor, tile);
	return !!actor.posicion && distanciaEntre(actor.posicion, tile.posicion) <= 1;
}

/** Cambia la parte del tile que tenía la cerradura (la puerta o el cofre) por `id`. */
function transformar(actor: Entidad, tile: Tile, { parte }: CerraduraDelTile, id: string): void {
	// Las referencias se validaron al cargar los datos.
	const definicion = EntidadFactory.obtenerDefinicion(id as IdEntidad);
	if (parte === 'feature') {
		tile.feature = definicion;
	} else {
		tile.terreno = definicion;
	}
	refrescarVisionDelJugador(tile, actor.flags.has('JUGADOR') ? actor : undefined);
}
