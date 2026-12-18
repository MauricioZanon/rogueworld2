import Mapa from '../../mapa/Mapa';
import { PosicionGlobal, PosicionLocal, obtenerGlobal, obtenerLocal } from '../../mapa/Posicion';
import Tile from '../../mapa/Tile';

/**
 * Las líneas de Bresenham entre dos tiles: la línea de visión (de los NPC, de la luz) y la trayectoria de un proyectil.
 * Sin dependencias de la visión ni de la luz, para que las dos las usen.
 */

/**
 * Si no hay tiles opacos entre las dos posiciones (sin contar los extremos), por una línea de Bresenham. Es simétrica:
 * prueba la línea en los dos sentidos, que pueden pasar por tiles distintos, y alcanza con que una esté libre.
 * Las posiciones tienen que estar en el mismo nivel.
 */
export function hayLineaDeVision(a: PosicionLocal, b: PosicionLocal): boolean {
	return hayLineaDeVisionGlobal(obtenerGlobal(a), obtenerGlobal(b));
}

/** `hayLineaDeVision` con posiciones globales (la usa la luz, que las tiene así). */
export function hayLineaDeVisionGlobal(desde: PosicionGlobal, hasta: PosicionGlobal): boolean {
	if (desde.z !== hasta.z) return false;
	if (Math.max(Math.abs(desde.x - hasta.x), Math.abs(desde.y - hasta.y)) <= 1) return true;
	return lineaLibre(desde, hasta) || lineaLibre(hasta, desde);
}

function lineaLibre(desde: PosicionGlobal, hasta: PosicionGlobal): boolean {
	return !linea(desde, hasta).slice(0, -1).some(esOpaco);
}

/**
 * Los tiles de la línea de Bresenham de `desde` a `hasta`, sin el primero y con el último. Las posiciones tienen que
 * ser distintas y estar en el mismo nivel. La usan también los hechizos de dirección (`magia/hechizos.ts`).
 */
export function linea(desde: PosicionGlobal, hasta: PosicionGlobal): Tile[] {
	const dx = Math.abs(hasta.x - desde.x);
	const dy = -Math.abs(hasta.y - desde.y);
	const pasoX = desde.x < hasta.x ? 1 : -1;
	const pasoY = desde.y < hasta.y ? 1 : -1;
	let error = dx + dy;
	let { x, y } = desde;
	const tiles: Tile[] = [];
	while (x !== hasta.x || y !== hasta.y) {
		const doble = 2 * error;
		if (doble >= dy) {
			error += dy;
			x += pasoX;
		}
		if (doble <= dx) {
			error += dx;
			y += pasoY;
		}
		tiles.push(Mapa.obtenerTile(obtenerLocal({ x, y, z: desde.z })));
	}
	return tiles;
}

/**
 * Por dónde vuela un proyectil de `desde` a `hasta` (spec `specs/archivo/13-ataques-a-distancia.md`, DIS-1): los tiles de la línea
 * de Bresenham, sin el de `desde` y con el de `hasta`. Como `hayLineaDeVision`, prueba los dos sentidos: si en el de ida
 * un tile opaco la corta y en el de vuelta no, usa la de vuelta (en el orden de `desde` a `hasta`). Si las dos están
 * cortadas, la de ida (quien la usa ve que está cortada). `null` si están en distintos niveles o son la misma posición.
 */
export function trayectoria(desde: PosicionLocal, hasta: PosicionLocal): Tile[] | null {
	const origen = obtenerGlobal(desde);
	const destino = obtenerGlobal(hasta);
	if (origen.z !== destino.z || (origen.x === destino.x && origen.y === destino.y)) return null;
	const ida = linea(origen, destino);
	if (!ida.slice(0, -1).some(esOpaco)) return ida;
	const vuelta = linea(destino, origen);
	const intermedios = vuelta.slice(0, -1).reverse();
	return intermedios.some(esOpaco) ? ida : [...intermedios, ida[ida.length - 1]];
}

export function esOpaco(tile: Tile): boolean {
	return tile?.terreno.flags.has('OPACO');
}
