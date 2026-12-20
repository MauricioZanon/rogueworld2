import type Entidad from './Entidad';
import type { Modificador } from './stats/tipos';

/**
 * El encumbrance (spec `specs/archivo/49-stamina-encumbrance-y-velocidad.md`, punto 4): se puede cargar más que el `pesoMaximo`, hasta
 * `CARGA_MAXIMA` veces, más lento y cansándose más. Acá están los umbrales y las cuentas, sin dependencias de `Stats`, que lo importa
 * (suma los modificadores en cada lectura: no se guardan). El nivel de un actor es `nivelDeEncumbrance`, en `inventario.ts`.
 */

/** Hasta cuántas veces su `pesoMaximo` puede cargar un actor. */
export const CARGA_MAXIMA = 2;

export const NIVELES_DE_ENCUMBRANCE = ['normal', 'cargado', 'muyCargado', 'sobrecargado'] as const;
export type NivelDeEncumbrance = typeof NIVELES_DE_ENCUMBRANCE[number];

/** Lo que cuesta un nivel: lo que le cambia a la `velocidad` y cuánto más (en fracción) cuesta lo que gasta stamina. */
export type PenalidadDeEncumbrance = { velocidad: number, gasto: number };
/** Un nivel: se entra al pasar `desde` (fracción del `pesoMaximo`, sin incluirla). */
export type UmbralDeEncumbrance = PenalidadDeEncumbrance & { nivel: NivelDeEncumbrance, desde: number };

/** Los niveles con penalidad, de menor a mayor (CRG-1). Hasta el 100 % del `pesoMaximo`, nada. */
export const UMBRALES_DE_ENCUMBRANCE: readonly UmbralDeEncumbrance[] = Object.freeze([
	{ nivel: 'cargado', desde: 1, velocidad: -10, gasto: 0.25 },
	{ nivel: 'muyCargado', desde: 1.25, velocidad: -25, gasto: 0.5 },
	{ nivel: 'sobrecargado', desde: 1.5, velocidad: -50, gasto: 1 },
] as const);

/** Cómo se llama cada nivel para el jugador. */
export const NOMBRES_DE_ENCUMBRANCE: Readonly<Record<NivelDeEncumbrance, string>> = Object.freeze({
	normal: 'unencumbered', cargado: 'encumbered', muyCargado: 'heavily encumbered', sobrecargado: 'overloaded',
});

/** La fuente del modificador de `velocidad` que da el encumbrance. */
export const FUENTE_ENCUMBRANCE = 'encumbrance';
/** Un margen para los errores de redondeo de sumar decimales (0.1 + 0.2...). */
export const MARGEN_DE_PESO = 1e-9;

/** La suma de los pesos de los items que lleva el actor, también los que tiene puestos, en kg (0 si no tiene inventario). */
export function pesoCargado(actor: Entidad): number {
	const equipados = Object.values(actor.inventarioComp?.equipo ?? {});
	return [...(actor.inventarioComp?.items ?? []), ...equipados].reduce((total, item) => total + item.peso, 0);
}

/** El nivel de quien lleva `cargado` kg con ese peso máximo. */
export function nivelPorCarga(cargado: number, maximo: number): NivelDeEncumbrance {
	const pasados = UMBRALES_DE_ENCUMBRANCE.filter(({ desde }) => cargado > (desde * maximo) + MARGEN_DE_PESO);
	return pasados[pasados.length - 1]?.nivel ?? 'normal';
}

export function penalidadDeEncumbrance(nivel: NivelDeEncumbrance): PenalidadDeEncumbrance {
	return UMBRALES_DE_ENCUMBRANCE.find((umbral) => umbral.nivel === nivel) ?? { velocidad: 0, gasto: 0 };
}

/** Lo que el nivel le cambia a la `velocidad`. */
export function modificadoresDeEncumbrance(nivel: NivelDeEncumbrance): Modificador[] {
	const { velocidad } = penalidadDeEncumbrance(nivel);
	return velocidad === 0 ? [] : [{ fuente: FUENTE_ENCUMBRANCE, nombre: NOMBRES_DE_ENCUMBRANCE[nivel], stat: 'velocidad', tipo: 'suma', valor: velocidad }];
}
