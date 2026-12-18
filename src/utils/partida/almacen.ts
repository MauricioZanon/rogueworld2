/**
 * Dónde se guarda el texto de la partida (ALM-3 de `specs/archivo/08-guardar-y-cargar.md`): en Electron, un archivo que escribe el
 * proceso principal (la API que expone `electron/preload.ts` en `window.rogueworld`); sin Electron (el juego en un
 * navegador), `localStorage`. Los tests pueden usar uno en memoria (`usarAlmacen`).
 */
export type AlmacenDePartida = {
	/** El texto guardado, o `null` si no hay partida. */
	leer: () => Promise<string | null>;
	/** Reemplaza la partida guardada. */
	escribir: (texto: string) => Promise<void>;
	borrar: () => Promise<void>;
	/** Como `escribir`, pero sincrónico: para guardar mientras se cierra la ventana (`beforeunload`). */
	escribirAlCerrar: (texto: string) => void;
};

/** Lo que el `preload` de Electron expone en `window.rogueworld`. */
export type ApiRogueworld = {
	partida: AlmacenDePartida;
	/** Cierra la app. */
	salir: () => void;
};

declare global {
	interface Window {
		rogueworld?: ApiRogueworld;
	}
}

export const CLAVE_PARTIDA = 'rogueworld2.partida';

export function almacenEnLocalStorage(): AlmacenDePartida {
	return {
		leer: async () => localStorage.getItem(CLAVE_PARTIDA),
		escribir: async (texto) => localStorage.setItem(CLAVE_PARTIDA, texto),
		borrar: async () => localStorage.removeItem(CLAVE_PARTIDA),
		escribirAlCerrar: (texto) => localStorage.setItem(CLAVE_PARTIDA, texto),
	};
}

/** Para los tests: guarda el texto en una variable. */
export function almacenEnMemoria(): AlmacenDePartida {
	let texto: string | null = null;
	return {
		leer: async () => texto,
		escribir: async (nuevo) => {
			texto = nuevo;
		},
		borrar: async () => {
			texto = null;
		},
		escribirAlCerrar: (nuevo) => {
			texto = nuevo;
		},
	};
}

let almacenPropio: AlmacenDePartida | null = null;

/** El que se fijó con `usarAlmacen`; si no, el de Electron si está, o el de `localStorage`. */
export function obtenerAlmacen(): AlmacenDePartida {
	return almacenPropio ?? window.rogueworld?.partida ?? almacenEnLocalStorage();
}

/** Fija el almacén (los tests); con `null`, vuelve al que corresponde. */
export function usarAlmacen(almacen: AlmacenDePartida | null): void {
	almacenPropio = almacen;
}
