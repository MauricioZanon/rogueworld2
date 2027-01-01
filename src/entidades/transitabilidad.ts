import type { DatosCondicion, DatosPeligro } from '../datos/esquemas/componentes';
import { tileCargado } from '../mapa/chunksCargados';
import { sonIguales } from '../mapa/Posicion';
import type Tile from '../mapa/Tile';
import { efectosConcedidos } from './efectos/concedidos';
import { RegistroDeEfectos } from './efectos/RegistroDeEfectos';
import type Entidad from './Entidad';
import { evitaLaTrampa, vuela } from './trampas';

export { vuela };

/**
 * La transitabilidad por actor (spec `specs/archivo/36-transitabilidad-por-actor.md`): qué terrenos pisa cada actor y qué terrenos son
 * peligrosos para él. `INTRANSITABLE` sigue siendo lo que no se pisa en general (lo que mira la generación del mundo); un
 * terreno con `paso` deja pasar a quien cumple alguna de sus condiciones, y un actor con `movimientoComp.soloPor` (el pez)
 * solo pisa los terrenos con alguno de esos flags. Sin dependencias de `Acciones` ni de `Efectos` (las usan `Tile` y la IA):
 * aplicar un peligro está en `peligros.ts`.
 */

/**
 * Si el actor cumple la condición (TRA-1): tiene el flag (con los de su raza y sus traits) o el efecto, activo o concedido por lo que
 * tiene puesto (MAGI-2 de `specs/archivo/38-contenido-magico.md`).
 */
export function cumpleCondicion(actor: Entidad, condicion: DatosCondicion): boolean {
	if ('flag' in condicion) return actor.flags.has(condicion.flag);
	return !!actor.efectos?.some(({ id }) => id === condicion.efecto) || efectosConcedidos(actor).includes(condicion.efecto);
}

/**
 * Si el actor puede pisar el terreno (TRA-4): si está limitado (`soloPor`), el terreno tiene alguno de esos flags; y el
 * terreno no es intransitable o el actor cumple alguna condición de su `paso`. Quien vuela, además, cruza cualquier agua (CRR-5 de
 * `specs/archivo/61-criaturas.md`). Embarcado, va por donde flota su bote. No mira si hay otro actor (`Tile.estaLibre`).
 */
export function puedePisar(actor: Entidad, terreno: Entidad | null | undefined): boolean {
	if (!terreno) return false;
	return boteDe(actor) ? admiteBotes(terreno) : pisaAPie(actor, terreno);
}

/**
 * El bote en el que va el actor (BOT-2 de `specs/archivo/67-pesca-y-botes.md`), o `undefined`: está donde dice `navegando`, que es donde está él.
 */
export function boteDe(actor: Entidad): Entidad | undefined {
	const { navegando, posicion } = actor;
	if (!navegando || !posicion || !sonIguales(navegando, posicion)) return undefined;
	const feature = tileCargado(navegando)?.feature;
	return feature?.bote ? feature : undefined;
}

/** Si un bote flota en el terreno (BOT-3 de la misma): agua con superficie, ni hielo ni un pasaje inundado. */
export function admiteBotes(terreno: Entidad | null | undefined): boolean {
	return !!terreno?.flags.has('AGUA') && !terreno.sumergido;
}

/** `puedePisar` sin contar el bote: si el actor puede estar ahí por su cuenta. */
export function pisaAPie(actor: Entidad, terreno: Entidad): boolean {
	const soloPor = actor.movimientoComp?.soloPor;
	if (soloPor && !soloPor.some((flag) => terreno.flags.has(flag))) return false;
	if (!terreno.flags.has('INTRANSITABLE')) return true;
	if (vuela(actor) && terreno.flags.has('AGUA')) return true;
	// Un `paso` sin condiciones (un sello, la roca viva) no deja pasar a nadie (BMS-1 de `specs/archivo/37-barreras-magicas.md`).
	return !!terreno.paso?.con?.some((condicion) => cumpleCondicion(actor, condicion));
}

/**
 * Lo que le cuesta al actor entrar al terreno, en pasos: su `costoMovimiento`, 1 si vuela (CRR-5 de `specs/archivo/61-criaturas.md`) o el `costo` del
 * bote en que va (BOT-3 de `specs/archivo/67-pesca-y-botes.md`).
 */
export function costoDePisar(actor: Entidad | undefined, terreno: Entidad | null | undefined): number {
	const bote = actor && boteDe(actor);
	if (bote) return bote.bote.costo;
	return actor && vuela(actor) ? 1 : terreno?.costoMovimiento ?? 1;
}

/** Si el terreno se cruza nadando (STM-2 de `specs/archivo/49-stamina-encumbrance-y-velocidad.md`): agua en la que quien nada puede entrar. */
export function seNada(terreno: Entidad | null | undefined): boolean {
	return !!terreno?.flags.has('AGUA') && !!terreno.paso?.con?.some((condicion) => 'flag' in condicion && condicion.flag === 'NADA');
}

/**
 * Los peligros del terreno del tile para el actor (PELT-2): los suyos, sin los que el actor cumple alguna condición de `salvo`.
 * Primero los dañinos, que son los que se confirman (AGU-3 de `specs/archivo/47-variantes-de-locaciones.md`).
 */
export function peligrosPara(actor: Entidad, tile: Tile): DatosPeligro[] {
	return peligrosDelTerreno(actor, tile.terrenoEfectivo);
}

/**
 * Los peligros del terreno para el actor (`peligrosPara`), sin el tile: para las consultas sin cargar el chunk. Al que vuela no lo tocan, ni los del
 * agua al que va en un bote.
 */
export function peligrosDelTerreno(actor: Entidad, terreno: Entidad | null | undefined): DatosPeligro[] {
	if (vuela(actor) || (boteDe(actor) && admiteBotes(terreno))) return [];
	const peligros = [terreno?.peligro ?? []].flat()
		.filter(({ salvo }) => !salvo?.some((condicion) => cumpleCondicion(actor, condicion)));
	return peligros.length > 1 ? [...peligros.filter(esDañino), ...peligros.filter((peligro) => !esDañino(peligro))] : peligros;
}

/** El principal de `peligrosPara` (el dañino, si hay), o `undefined` si no le toca ninguno. */
export function peligroPara(actor: Entidad, tile: Tile): DatosPeligro | undefined {
	return peligrosPara(actor, tile)[0];
}

/**
 * Si el peligro daña: su efecto, o alguno en el que evoluciona (`alVencer`), tiene daño periódico (como la quemadura, o la fiebre
 * del pantano, que se vuelve podredumbre: BMP-3 de `specs/archivo/37-barreras-magicas.md`). Mojarse, no.
 */
export function esDañino(peligro: DatosPeligro): boolean {
	const vistos = new Set<string>();
	for (let id: string | undefined = peligro.efecto; id && !vistos.has(id); id = RegistroDeEfectos.obtener(id).alVencer) {
		vistos.add(id);
		if (RegistroDeEfectos.obtener(id).periodico?.daño) return true;
	}
	return false;
}

/**
 * Si el tile daña al actor: su terreno (AGU-5 de `specs/archivo/47-variantes-de-locaciones.md`) o una trampa que ve (TRP-4 de
 * `specs/archivo/56-refugio-y-base.md`). A diferencia del fuego, no se apaga ni se mueve, así que los
 * caminos lo evitan también donde el actor lo recuerda y no lo está viendo.
 */
export function terrenoDañino(actor: Entidad, tile: Tile): boolean {
	return dañaElTerreno(actor, tile.terrenoEfectivo) || evitaLaTrampa(actor, tile);
}

/** Si el terreno daña al actor (`terrenoDañino`, sin el tile). */
export function dañaElTerreno(actor: Entidad, terreno: Entidad | null | undefined): boolean {
	const [peligro] = peligrosDelTerreno(actor, terreno);
	return !!peligro && esDañino(peligro);
}

/**
 * Si el tile es peligroso para el actor (PELT-2): quema (el fuego, una fogata), tiene un peligro dañino para él o una trampa que ve. Los NPC no
 * entran (PELT-4) y el jugador lo confirma antes (TRAU-3).
 */
export function esPeligroso(actor: Entidad, tile: Tile): boolean {
	return tile.quema() || terrenoDañino(actor, tile);
}
