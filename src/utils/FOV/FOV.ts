import Entidad from '../../entidades/Entidad';
import { Stats } from '../../entidades/stats/stats';
import { VisionComp } from '../../entidades/componentes/VisionComp';
import Mapa from '../../mapa/Mapa';
import { PosicionGlobal, PosicionLocal, distanciaEntre, obtenerGlobal, obtenerLocal } from '../../mapa/Posicion';
import Tile from '../../mapa/Tile';
import { EventManager } from '../event-manager/eventManager';

type Slope = {
	X: number
	Y: number
}

/*
	OCTANTES:	RECORRIDO (desde el centro hacia el extremo)
	 \2 1/		  \> </
	 3\ /0		  V\ /V
		4/ \7		  ^/ \^
	 /5 6\		  /> <\
*/

/**
 * Recalcula el FOV después de que el actor se movió, solo si alguien lo usa. Hoy solo se usa el del jugador:
 * calcular el de cada NPC en cada paso era casi todo el costo de un turno. Los NPC ven al jugador con `puedeVer`,
 * que usa el FOV del jugador.
 */
export function actualizarVision(actor: Entidad): void {
	if (actor.flags.has('JUGADOR')) {
		calcularFOV(actor);
	}
}

/**
 * Recalcula el FOV del jugador si ve el tile, después de que el tile cambió de opacidad (por ejemplo, al abrir o
 * cerrar una puerta). Un tile que el jugador no ve no le cambia lo que ve: lo que hay detrás tampoco se ve.
 */
export function refrescarVisionDelJugador(tile: Tile): void {
	const jugador = EventManager.obtenerJugador();
	if (jugador?.visionComp?.tilesVisibles?.has(tile)) {
		calcularFOV(jugador);
	}
}

/**
 * Si `observador` ve a `objetivo`: están en el mismo nivel, a una distancia dentro del rango de visión del
 * observador, y además:
 * - si el objetivo tiene su FOV calculado (hoy, solo el jugador), el objetivo ve el tile del observador. La visión
 *   es simétrica: así un NPC nunca ve al jugador sin que el jugador lo vea a él;
 * - si el que lo tiene es el observador, el observador ve el tile del objetivo;
 * - si ninguno lo tiene (dos NPC), hay línea de visión entre los dos (`hayLineaDeVision`). Calcular el FOV de cada
 *   NPC en cada paso era casi todo el costo de un turno.
 */
export function puedeVer(observador: Entidad, objetivo: Entidad): boolean {
	// Sin `visionComp` no ve nada; con rango 0, tampoco.
	const rango = observador.visionComp ? Stats.valor(observador, 'rangoVision') : 0;
	if (!rango || !observador.posicion || !objetivo.posicion) {
		return false;
	}
	if (distanciaEntre(observador.posicion, objetivo.posicion) > rango) {
		return false;
	}
	const visiblesDelObjetivo = objetivo.visionComp?.tilesVisibles;
	if (visiblesDelObjetivo) {
		return visiblesDelObjetivo.has(Mapa.obtenerTile(observador.posicion));
	}
	const visiblesDelObservador = observador.visionComp?.tilesVisibles;
	if (visiblesDelObservador) {
		return visiblesDelObservador.has(Mapa.obtenerTile(objetivo.posicion));
	}
	return hayLineaDeVision(observador.posicion, objetivo.posicion);
}

/**
 * Si no hay tiles opacos entre las dos posiciones (sin contar los extremos), por una línea de Bresenham. Es simétrica:
 * prueba la línea en los dos sentidos, que pueden pasar por tiles distintos, y alcanza con que una esté libre.
 * Las posiciones tienen que estar en el mismo nivel.
 */
export function hayLineaDeVision(a: PosicionLocal, b: PosicionLocal): boolean {
	const desde = obtenerGlobal(a);
	const hasta = obtenerGlobal(b);
	if (desde.z !== hasta.z) return false;
	return lineaLibre(desde, hasta) || lineaLibre(hasta, desde);
}

function lineaLibre(desde: PosicionGlobal, hasta: PosicionGlobal): boolean {
	return !linea(desde, hasta).slice(0, -1).some(esOpaco);
}

/**
 * Los tiles de la línea de Bresenham de `desde` a `hasta`, sin el primero y con el último. Las posiciones tienen que
 * ser distintas y estar en el mismo nivel.
 */
function linea(desde: PosicionGlobal, hasta: PosicionGlobal): Tile[] {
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
 * Por dónde vuela un proyectil de `desde` a `hasta` (spec `specs/archivo/ataques-a-distancia.md`, DIS-1): los tiles de la línea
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

export function calcularFOV(entity: Entidad): void {
	const vc: VisionComp = entity.visionComp;
	const origen: Tile = Mapa.obtenerTile(entity.posicion);
	// Un Set nuevo en cada cálculo: quien dibuja detecta el cambio comparando la referencia.
	vc.tilesVisibles = new Set([origen]);
	const rango = Stats.valor(entity, 'rangoVision');
		
	for(let i = 0; i < 8; i++) {
		calcular(i, origen, vc, rango, 1, {X: 1, Y: 1}, {X: 1, Y: 0});
	}
	recordar(vc);
}

/** Guarda en la memoria cómo se ve ahora cada tile visible (ver `VisionComp.memoria`). */
function recordar(vc: VisionComp): void {
	vc.memoria ??= new Map();
	vc.tilesVisibles.forEach((tile) => {
		const simbolo = (tile.itemDeArriba ?? tile.feature ?? tile.terreno)?.renderComp.simbolo;
		if (simbolo) vc.memoria.set(tile, simbolo);
	});
}

function esOpaco(tile: Tile): boolean {
	return tile?.terreno.flags.has("OPACO");
}

const correccionSlopeInicial = 0.15;
const correccionNuevoSlope = 0.25;
	
function calcular(octante: number, origen: Tile, vc: VisionComp, rango: number, x: number, top: Slope, bottom: Slope) {
	const {tilesVisibles} = vc;

	while(x <= rango) {
		const topY = top.X == 1 ? x : Math.round(((((x * 2) + correccionSlopeInicial) * top.Y) + top.X - correccionSlopeInicial) / (top.X * 2));
		const bottomY = bottom.Y == 0 ? 0 : Math.round(((((x * 2) - correccionSlopeInicial) * bottom.Y) + bottom.X) / (bottom.X * 2));
		
		let interrumpeVision = -1; // 0:false, 1:true, -1:not applicable
		for (let y = topY; y >= bottomY; y--) {
			const posGlobal = obtenerGlobal(origen.posicion);
			
			switch (octante) {
				case 0:
					posGlobal.x += x;
					posGlobal.y -= y;
					break;
				case 1:
					posGlobal.x += y;
					posGlobal.y -= x;
					break;
				case 2:
					posGlobal.x -= y;
					posGlobal.y -= x;
					break;
				case 3:
					posGlobal.x -= x;
					posGlobal.y -= y;
					break;
				case 4:
					posGlobal.x -= x;
					posGlobal.y += y;
					break;
				case 5:
					posGlobal.x -= y;
					posGlobal.y += x;
					break;
				case 6:
					posGlobal.x += y;
					posGlobal.y += x;
					break;
				case 7:
					posGlobal.x += x;
					posGlobal.y += y;
					break;
			}
			
			const tileEvaluado: Tile = Mapa.obtenerTile(obtenerLocal(posGlobal));
			tilesVisibles.add(tileEvaluado);

			if (esOpaco(tileEvaluado)) {
				if (interrumpeVision == 0) {
					const newBottom: Slope = {X: (x) + correccionNuevoSlope, Y: (y) + correccionNuevoSlope};
					if (y == bottomY) {
						bottom = newBottom;
						break;
					} else {
						calcular(octante, origen, vc, rango, x+1, top, newBottom);
					}
				}
				interrumpeVision = 1;
			} else {
				if (interrumpeVision == 1){
					top = {X: (x) + correccionNuevoSlope, Y: (y) + correccionNuevoSlope};
				}
				interrumpeVision = 0;
			}
		}

		if (interrumpeVision != 0) {
			break; // if the column ended in a clear tile, continue processing the current sector
		}
		x++;
	}
}
