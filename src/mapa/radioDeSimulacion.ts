/**
 * A cuántos chunks del jugador (en x e y) se simula el mundo (ver Simulación por cercanía). Está aparte, sin dependencias, porque
 * `locaciones.ts` lo usa al cargarse, y el `EventManager` puede estar a medio cargar (el ciclo pasa por las acciones de los encargos).
 */
export const RADIO_DE_SIMULACION = 2;
