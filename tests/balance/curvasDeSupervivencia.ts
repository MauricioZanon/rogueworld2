import { FechaDeInicio, OpcionesDeDias, RegistroDeDias, simularDias, VETERANO_DEL_VERANO } from './simuladorDeDias';

/**
 * Las curvas de la supervivencia (`specs/archivo/65-balance-de-supervivencia.md`): qué se le pide a cada política del bot superviviente. Los porqués
 * están en `docs/balance.md`. Las defienden los `curvasDeSupervivencia*.test.ts`, uno por curva para que corran a la vez.
 */

/** La primera semana del soldado en la pradera. */
export const PRIMERA_SEMANA = { dias: 7, sobrevive: 0.9, pasaHambreOSed: 0.5 };
/** Los días enfermo por semana, en la mediana, del que bebe del lago sin hervir. */
export const AGUA_DEL_LAGO = { dias: 7, diasEnfermo: 1 };
/** Cuántos no pasan el invierno: mueren o quedan famélicos antes de la primavera. */
export const EL_INVIERNO = { alDia: 0.8, previsor: 0.2 };

/** El que no guardó llega al invierno sin nada; el previsor empieza con el otoño, que es cuando se prepara. */
export const PRINCIPIO_DEL_INVIERNO: FechaDeInicio = { estacion: 'invierno', dia: 1 };
export const FIN_DEL_VERANO: FechaDeInicio = { estacion: 'verano', dia: 30 };
const DIAS_DEL_INVIERNO = 30;
const DIAS_DESDE_EL_FIN_DEL_VERANO = 61;
/** El umbral de hambre de quien se está muriendo de hambre (`starving`). */
const FAMELICO = 3;

/** Las semillas de una curva: las que se piden, o las de la variable `SEMILLAS` (para medirla con más). */
export function semillas(cuantas: number): string[] {
	return Array.from({ length: Number(process.env.SEMILLAS ?? cuantas) }, (_, i) => String(i + 1));
}

/** Los registros de esa partida con cada semilla. */
export function conCadaSemilla(cuantas: number, opciones: Omit<OpcionesDeDias, 'semilla'>): RegistroDeDias[] {
	return semillas(cuantas).map((semilla) => simularDias({ semilla, ...opciones }));
}

export function pasoHambreOSed({ dias }: RegistroDeDias): boolean {
	return dias.some(({ necesidades }) => necesidades.hunger > 0 || necesidades.thirst > 0);
}

/** Si murió o quedó famélico: no pasó el invierno. */
export function noLoPaso({ dias, vivo }: RegistroDeDias): boolean {
	return !vivo || dias.some(({ necesidades }) => necesidades.hunger >= FAMELICO);
}

/** El invierno de una política, hasta que se sabe cómo termina. */
export function elInvierno(politica: 'previsor' | 'al_dia'): Omit<OpcionesDeDias, 'semilla'> {
	const previsor = politica === 'previsor';
	return {
		politica,
		perfil: VETERANO_DEL_VERANO,
		inicio: previsor ? FIN_DEL_VERANO : PRINCIPIO_DEL_INVIERNO,
		dias: previsor ? DIAS_DESDE_EL_FIN_DEL_VERANO : DIAS_DEL_INVIERNO,
		hasta: noLoPaso,
	};
}

export function fraccion<T>(cosas: readonly T[], cumple: (cosa: T) => boolean): number {
	return cosas.filter(cumple).length / cosas.length;
}

export function mediana(numeros: readonly number[]): number {
	const orden = [...numeros].sort((a, b) => a - b);
	const medio = Math.floor(orden.length / 2);
	return orden.length % 2 ? orden[medio] : (orden[medio - 1] + orden[medio]) / 2;
}
