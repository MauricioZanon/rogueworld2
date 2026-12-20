import RNG from '../utils/RNG/RNG';
import { RegistroDeEfectos } from './efectos/RegistroDeEfectos';
import type Entidad from './Entidad';
import { PARTE_CABEZA } from './RegistroDeCuerpos';
import type { Modificador, Stat } from './stats/tipos';

/**
 * El dolor (spec `specs/archivo/50-partes-del-cuerpo.md`, punto 6): un número del actor (`actor.dolor`, de 0 a 100, estado que se guarda) que
 * suben los golpes y baja el reloj, sin bajar del piso de sus efectos (una fractura). Los calmantes restan de lo que siente, no del número.
 * Sin dependencias de `Stats`, que lo importa para sumar sus modificadores en cada lectura.
 */

/** Cuánto dolor suma cada punto de daño de un golpe, y por cuánto se multiplica en la cabeza. */
export const DOLOR_POR_DAÑO = 2;
export const DOLOR_EN_LA_CABEZA = 1.5;
export const DOLOR_MAXIMO = 100;
/** Cuánto baja por minuto de juego. */
export const DOLOR_QUE_BAJA = 1;
/** Con un dolor insoportable, la chance de perder cada turno. */
export const CHANCE_DE_PARALIZARSE = 0.2;

export type NivelDeDolor = 'leve' | 'fuerte' | 'muyFuerte' | 'insoportable';

/** Desde qué dolor (el que siente) empieza cada nivel, del más leve al más grave. */
export const UMBRALES_DE_DOLOR: Readonly<Record<NivelDeDolor, number>> = Object.freeze({ leve: 20, fuerte: 40, muyFuerte: 60, insoportable: 80 });
const NIVELES = Object.keys(UMBRALES_DE_DOLOR) as NivelDeDolor[];

/** Lo que cada nivel les resta a los stats de `STATS_DEL_DOLOR`. */
export const PENALIDAD_POR_DOLOR: Readonly<Record<NivelDeDolor, number>> = Object.freeze({ leve: -1, fuerte: -2, muyFuerte: -3, insoportable: -5 });
export const STATS_DEL_DOLOR: readonly Stat[] = ['STR', 'DEX', 'INT', 'CUN', 'percepcion'];

/** La fuente de sus modificadores. */
export const FUENTE_DEL_DOLOR = 'dolor';

/** Cómo se llama cada nivel para el jugador (`Pain: severe`). */
export const TEXTOS_DEL_DOLOR: Readonly<Record<NivelDeDolor, string>> = Object.freeze({
	leve: 'mild', fuerte: 'severe', muyFuerte: 'very severe', insoportable: 'unbearable',
});

export const DEMASIADO_DOLOR_PARA_DESCANSAR = 'You\'re in too much pain to rest.';
export const DEMASIADO_DOLOR_PARA_DORMIR = 'You\'re in too much pain to sleep.';
export const DEMASIADO_DOLOR_PARA_LEER = 'You\'re in too much pain to read.';

const MS_POR_MINUTO = 60_000;

/** La suma de ese campo en los efectos del actor. */
function sumaDe(actor: Entidad, campo: 'dolor' | 'calmante'): number {
	return (actor.efectos ?? []).reduce((total, { id }) => total + (RegistroDeEfectos.obtener(id)[campo] ?? 0), 0);
}

/** Cuánto le duele: lo que guardaron los golpes o, si es más, el piso de sus efectos. */
export function dolorDe(actor: Entidad): number {
	return Math.min(DOLOR_MAXIMO, Math.max(actor.dolor ?? 0, sumaDe(actor, 'dolor')));
}

/** Cuánto siente: el dolor menos sus calmantes (DLR-1). */
export function dolorQueSiente(actor: Entidad): number {
	return Math.max(0, dolorDe(actor) - sumaDe(actor, 'calmante'));
}

/** El nivel de un dolor, o `null` si no molesta. */
function nivelDe(dolor: number): NivelDeDolor | null {
	return [...NIVELES].reverse().find((nivel) => dolor >= UMBRALES_DE_DOLOR[nivel]) ?? null;
}

/** El nivel del dolor que siente, o `null` si no molesta (DLR-1). */
export function nivelDeDolor(actor: Entidad): NivelDeDolor | null {
	return nivelDe(dolorQueSiente(actor));
}

/** Si el dolor que siente es de ese nivel o peor. */
export function leDuele(actor: Entidad, nivel: NivelDeDolor): boolean {
	return dolorQueSiente(actor) >= UMBRALES_DE_DOLOR[nivel];
}

/** El dolor que suma un golpe (DLR-2): por su daño, más en la cabeza. */
export function dolerle(actor: Entidad, daño: number, parte?: string): void {
	if (daño <= 0) return;
	const suma = daño * DOLOR_POR_DAÑO * (parte === PARTE_CABEZA ? DOLOR_EN_LA_CABEZA : 1);
	actor.dolor = Math.min(DOLOR_MAXIMO, dolorDe(actor) + suma);
}

/** El dolor que se le pasa en `milisegundos` de juego, sin bajar del piso de sus efectos (DLR-2). */
export function bajarDolor(actor: Entidad, milisegundos: number): void {
	if (actor.dolor === undefined) return;
	const dolor = Math.max(sumaDe(actor, 'dolor'), actor.dolor - (DOLOR_QUE_BAJA * milisegundos / MS_POR_MINUTO));
	if (dolor > 0) {
		actor.dolor = Math.min(actor.dolor, dolor);
	} else {
		delete actor.dolor;
	}
}

/** Lo que el dolor le cambia al stat (DLR-3). Se calcula en cada lectura: no se guarda. */
export function modificadoresDelDolor(actor: Entidad, stat: Stat): Modificador[] {
	if (!STATS_DEL_DOLOR.includes(stat)) return [];
	const nivel = nivelDeDolor(actor);
	return nivel ? [{ fuente: FUENTE_DEL_DOLOR, nombre: `${ TEXTOS_DEL_DOLOR[nivel] } pain`, stat, tipo: 'suma', valor: PENALIDAD_POR_DOLOR[nivel] }] : [];
}

/** La tirada del dolor insoportable: en el juego, del `RNG`; los tests la fijan. De 0 a 1: pierde el turno si es menor que la chance. */
export type DadosDelDolor = { dolor: () => number };

/** Si el dolor le hace perder este turno (DLR-3). Solo con un dolor insoportable tira: el resto no consume números del `RNG`. */
export function loParalizaElDolor(actor: Entidad, dados: DadosDelDolor = { dolor: () => RNG.getRandom() }): boolean {
	return leDuele(actor, 'insoportable') && dados.dolor() < CHANCE_DE_PARALIZARSE;
}
