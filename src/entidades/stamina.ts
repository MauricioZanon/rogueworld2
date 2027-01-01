import { Efectos } from './efectos/Efectos';
import type Entidad from './Entidad';
import { penalidadDeEncumbrance } from './encumbrance';
import { GASTO_POR_ESTORBO } from './estorbo';
import { nivelDeEncumbrance } from './inventario';
import { Stats } from './stats/stats';

/**
 * La stamina (spec `specs/archivo/49-stamina-encumbrance-y-velocidad.md`, punto 2): una reserva que se gasta al pelear, correr y nadar (y un
 * poco al caminar) y se recupera con el reloj. El máximo y la recuperación son stats derivados (`staminaMaxima`,
 * `recuperacionDeStamina`); la actual es estado del actor (`stamina`), que sin el campo está llena y se lee recortada al máximo, como el
 * maná. Con poca, el actor está agitado (`winded`), y sin nada, exhausto (`spent`): dos efectos permanentes que se aplican y se quitan
 * solos al cambiar la stamina. Un actor sin atributos no tiene stamina: no gasta nada.
 */

/** Un ataque cuerpo a cuerpo, más el peso del arma en kg (STM-2). */
export const GASTO_POR_ATAQUE = 1;
/** Un disparo o algo arrojado. */
export const GASTO_POR_DISPARO = 1;
/** Esquivar un ataque. */
export const GASTO_POR_ESQUIVA = 0.5;
/** Un paso caminando: menos de lo que se recupera en ese segundo. */
export const GASTO_POR_PASO = 0.5;
/** Un paso nadando, en lugar del de caminar. */
export const GASTO_POR_PASO_NADANDO = 2;
/** En un bote (BOT-3 de `specs/archivo/67-pesca-y-botes.md`). */
export const GASTO_POR_PASO_REMANDO = 1;
/** Un paso corriendo, en lugar del de caminar. */
export const GASTO_POR_PASO_CORRIENDO = 3;
/** Por debajo de esta fracción de la máxima, el actor está agitado (STM-4). */
export const UMBRAL_AGITADO = 0.25;

/** El efecto de tener poca stamina y el de no tener nada. */
export const EFECTO_AGITADO = 'winded';
export const EFECTO_EXHAUSTO = 'spent';
const EFECTOS_DE_STAMINA = [EFECTO_AGITADO, EFECTO_EXHAUSTO] as const;

const MS_POR_SEGUNDO = 1000;

/** Si el actor se cansa: sin atributos, la máxima es 0, y un incansable (un no muerto, IAT-2 de `specs/archivo/51-ia-tactica.md`) no gasta nada. */
function tieneStamina(actor: Entidad): boolean {
	return !actor.aiComp?.incansable && Stats.valor(actor, 'staminaMaxima') > 0;
}

/** La stamina que tiene, con decimales: la guardada, sin pasar de la máxima, o la máxima sin el campo. */
export function staminaDe(actor: Entidad): number {
	const maxima = Stats.valor(actor, 'staminaMaxima');
	return actor.stamina === undefined ? maxima : Math.min(actor.stamina, maxima);
}

/** Si tiene menos de `UMBRAL_AGITADO` de la máxima. */
export function estaAgitado(actor: Entidad): boolean {
	return tieneStamina(actor) && staminaDe(actor) < UMBRAL_AGITADO * Stats.valor(actor, 'staminaMaxima');
}

/** Si no le queda nada. */
export function estaExhausto(actor: Entidad): boolean {
	return tieneStamina(actor) && staminaDe(actor) <= 0;
}

/** Por cuánto se multiplica todo lo que gasta: 1 más lo del estorbo (ESB-3) y lo del encumbrance (CRG-1). */
export function multiplicadorDeGasto(actor: Entidad): number {
	return 1 + (GASTO_POR_ESTORBO * Stats.valor(actor, 'estorbo')) + penalidadDeEncumbrance(nivelDeEncumbrance(actor)).gasto;
}

/**
 * Le resta esa cantidad por `multiplicadorDeGasto`, sin bajar de 0, y actualiza sus efectos. Salvo `caminando`, en este turno no recupera
 * (STM-3).
 */
export function gastarStamina(actor: Entidad, cantidad: number, { caminando = false } = {}): void {
	if (!tieneStamina(actor)) return;
	if (!caminando) actor.gastoStamina = true;
	fijarStamina(actor, staminaDe(actor) - (cantidad * multiplicadorDeGasto(actor)));
}

/**
 * Le suma lo que recupera en `milisegundos` de juego (`recuperacionDeStamina` por segundo), sin pasar de la máxima; nada si en el turno que
 * termina gastó en otra cosa que caminar (STM-3). Lo llama `regenerar`.
 */
export function recuperarStamina(actor: Entidad, milisegundos: number): void {
	const gasto = actor.gastoStamina;
	delete actor.gastoStamina;
	if (gasto || actor.stamina === undefined) return;
	fijarStamina(actor, staminaDe(actor) + (Stats.valor(actor, 'recuperacionDeStamina') * milisegundos / MS_POR_SEGUNDO));
}

export function llenarStamina(actor: Entidad): void {
	delete actor.gastoStamina;
	if (actor.stamina !== undefined) fijarStamina(actor, Infinity);
}

/** Pone la stamina en ese valor, entre 0 y la máxima (llena, sin el campo), y actualiza sus efectos. */
export function fijarStamina(actor: Entidad, valor: number): void {
	if (valor >= Stats.valor(actor, 'staminaMaxima')) {
		delete actor.stamina;
	} else {
		actor.stamina = Math.max(0, valor);
	}
	actualizarEfectos(actor);
}

/** Si el efecto es uno de los de la stamina (el sidebar los muestra con ella, no con los demás). */
export function esEfectoDeStamina(id: string): boolean {
	return (EFECTOS_DE_STAMINA as readonly string[]).includes(id);
}

function efectoQueLeToca(actor: Entidad): string | null {
	// Llena, sin calcular la máxima: es lo de casi todos los actores en casi todos los turnos.
	if (actor.stamina === undefined) return null;
	if (estaExhausto(actor)) return EFECTO_EXHAUSTO;
	return estaAgitado(actor) ? EFECTO_AGITADO : null;
}

/** Si el efecto que tiene no es el que le toca, lo cambia (STM-4): como los umbrales de las necesidades, avisa solo al cambiar. */
function actualizarEfectos(actor: Entidad): void {
	const leToca = efectoQueLeToca(actor);
	EFECTOS_DE_STAMINA.filter((id) => id !== leToca).forEach((id) => Efectos.quitar(actor, id));
	if (leToca && !Efectos.tiene(actor, leToca)) Efectos.aplicar(actor, leToca);
}
