import * as fs from 'fs';
import * as path from 'path';

/**
 * La partida guardada en el disco, para el proceso principal (ALM-1 de `specs/archivo/08-guardar-y-cargar.md`): un archivo JSON en
 * la carpeta de datos del usuario. El renderer no tiene Node: le llega por IPC (ver `preload.ts`).
 */

export const NOMBRE_DEL_ARCHIVO = 'partida.json';

function archivoEn(carpeta: string): string {
	return path.join(carpeta, NOMBRE_DEL_ARCHIVO);
}

/** El texto guardado, o `null` si no hay partida. */
export function leerPartida(carpeta: string): string | null {
	try {
		return fs.readFileSync(archivoEn(carpeta), 'utf8');
	} catch (error) {
		if ((error as { code?: string }).code === 'ENOENT') return null;
		throw error;
	}
}

/**
 * Escribe el texto en un archivo temporal y después lo renombra: si la app se cierra a mitad de la escritura, queda el
 * guardado anterior entero. Crea la carpeta si no existe.
 */
export function escribirPartida(carpeta: string, texto: string): void {
	// Llega por IPC: que el renderer no pueda escribir otra cosa.
	if (typeof texto !== 'string') {
		throw new Error('La partida guardada tiene que ser un texto');
	}
	fs.mkdirSync(carpeta, { recursive: true });
	const temporal = `${ archivoEn(carpeta) }.tmp`;
	fs.writeFileSync(temporal, texto, 'utf8');
	fs.renameSync(temporal, archivoEn(carpeta));
}

/** Borra la partida guardada; sin partida, no hace nada. */
export function borrarPartida(carpeta: string): void {
	fs.rmSync(archivoEn(carpeta), { force: true });
}
