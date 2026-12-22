import * as fs from 'fs';
import * as path from 'path';
import * as zlib from 'zlib';

/**
 * La partida guardada en el disco, para el proceso principal (ALM-1 de `specs/archivo/08-guardar-y-cargar.md`): un archivo JSON
 * comprimido con gzip (PLC-1 de `specs/archivo/52-partidas-largas.md`) en la carpeta de datos del usuario. El renderer no tiene Node: le
 * llega el texto por IPC (ver `preload.ts`), sin comprimir.
 */

export const NOMBRE_DEL_ARCHIVO = 'partida.json.gz';
/** El de antes de comprimir: se lee si no hay uno comprimido, y guardar lo borra. */
export const NOMBRE_DEL_ARCHIVO_VIEJO = 'partida.json';

function archivoEn(carpeta: string): string {
	return path.join(carpeta, NOMBRE_DEL_ARCHIVO);
}

function archivoViejoEn(carpeta: string): string {
	return path.join(carpeta, NOMBRE_DEL_ARCHIVO_VIEJO);
}

/** El contenido del archivo, o `null` si no existe. */
function leerSiExiste(archivo: string): Buffer | null {
	try {
		return fs.readFileSync(archivo);
	} catch (error) {
		if ((error as { code?: string }).code === 'ENOENT') return null;
		throw error;
	}
}

/** El texto guardado (el comprimido o, si no hay, el viejo sin comprimir), o `null` si no hay partida. */
export function leerPartida(carpeta: string): string | null {
	const comprimido = leerSiExiste(archivoEn(carpeta));
	if (comprimido) return zlib.gunzipSync(comprimido).toString('utf8');
	return leerSiExiste(archivoViejoEn(carpeta))?.toString('utf8') ?? null;
}

/**
 * Comprime el texto en un archivo temporal y después lo renombra: si la app se cierra a mitad de la escritura, queda el
 * guardado anterior entero. Después borra el archivo viejo sin comprimir, si había. Crea la carpeta si no existe.
 */
export function escribirPartida(carpeta: string, texto: string): void {
	// Llega por IPC: que el renderer no pueda escribir otra cosa.
	if (typeof texto !== 'string') {
		throw new Error('La partida guardada tiene que ser un texto');
	}
	fs.mkdirSync(carpeta, { recursive: true });
	const temporal = `${ archivoEn(carpeta) }.tmp`;
	fs.writeFileSync(temporal, zlib.gzipSync(Buffer.from(texto, 'utf8')));
	fs.renameSync(temporal, archivoEn(carpeta));
	fs.rmSync(archivoViejoEn(carpeta), { force: true });
}

/** Borra la partida guardada (la comprimida y la vieja); sin partida, no hace nada. */
export function borrarPartida(carpeta: string): void {
	fs.rmSync(archivoEn(carpeta), { force: true });
	fs.rmSync(archivoViejoEn(carpeta), { force: true });
}
