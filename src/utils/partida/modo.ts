/**
 * El modo de la partida, elegido al empezarla y guardado con ella (spec `specs/archivo/08-guardar-y-cargar.md`): en el normal,
 * morir borra la partida guardada (permadeath); en el explorador, se puede volver a cargar el último guardado.
 */
export const MODOS_DE_PARTIDA = ['normal', 'explorador'] as const;
export type ModoDePartida = typeof MODOS_DE_PARTIDA[number];

let modo: ModoDePartida = 'normal';

export function obtenerModo(): ModoDePartida {
	return modo;
}

/** Lo llaman `comenzarNuevaPartida` y `restaurarPartida`: el modo no cambia durante la partida. */
export function usarModo(nuevo: ModoDePartida): void {
	modo = nuevo;
}
