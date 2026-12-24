import { TAMAÑO_CHUNK } from '../../mapa/Chunk';
import { biomaDelTile } from '../../mapa/biomas/biomas';
import { Locacion, construirRegion, locacionDeLaRegion, locacionEn } from '../../mapa/locaciones/locaciones';
import { copiaDeRegion, regionDe } from '../../mapa/locaciones/regiones';
import Mapa from '../../mapa/Mapa';
import { TIPOS_DE_TIEMPO, temperaturaDelAire, tiempoDelCieloEn } from '../../mapa/meteorologia/meteorologia';
import { ChunkPos, PosicionLocal, obtenerGlobal } from '../../mapa/Posicion';
import { RegionesConstruidas } from '../../mapa/regionesConstruidas';
import Tile from '../../mapa/Tile';
import { EventManager } from '../../utils/event-manager/eventManager';
import { actualizarVision } from '../../utils/FOV/FOV';
import RNG from '../../utils/RNG/RNG';
import { horaDelDia } from '../../utils/tiempo/calendario';
import { Tiempo } from '../../utils/tiempo/Tiempo';
import { IdEntidad } from '../../types/types';
import type Entidad from '../Entidad';
import EntidadFactory from '../EntidadFactory';
import { terrenoDañino } from '../transitabilidad';
import { MemoriaDeTiles } from '../vision/memoria';

/**
 * El mundo y el reloj desde el menú de debug (punto 4 de `specs/archivo/menu-de-debug.md`): mover al jugador a cualquier lado,
 * revelar lo que hay alrededor y saltar en el tiempo.
 */

/** Hasta cuántas regiones de distancia se listan las locaciones (DBGM-2). */
export const RADIO_DE_DEBUG = 10;
/** Cuántos chunks alrededor del jugador revela `revelarMapa` (DBGM-3). */
export const RADIO_DE_REVELAR = 2;
/** Cuántas horas se puede adelantar el reloj de una vez (DBGM-5). */
export const HORAS_MAXIMAS = 240;

const MS_POR_HORA = 60 * 60 * 1000;

/**
 * Lleva al actor a ese tile o, si no puede pararse ahí, al libre más cercano para él que no lo dañe (DBGM-2): genera el chunk si no existe,
 * descarta su camino y su actividad, despierta la zona nueva (con sus locaciones y su fauna) y recalcula su FOV. Devuelve el
 * tile en que quedó, o `null` si no hay ninguno libre cerca (y no lo mueve).
 */
export function teletransportar(actor: Entidad, destino: PosicionLocal): Tile | null {
	const elegido = Mapa.obtenerTile(destino);
	const tile = Mapa.buscarTileLibreCercano(destino, TAMAÑO_CHUNK, (candidato) => candidato === elegido || !terrenoDañino(actor, candidato), actor);
	if (!tile) return null;
	const origen = actor.posicion ? Mapa.obtenerTile(actor.posicion) : null;
	if (origen?.actor === actor) origen.actor = null;
	tile.actor = actor;
	if (actor.movimientoComp) actor.movimientoComp.path = [];
	delete actor.actividad;
	EventManager.actualizarCercania();
	actualizarVision(actor);
	return tile;
}

/**
 * Un nivel arriba (`-1`) o abajo (`1`) en la misma columna (DBGM-2): no sube de la superficie. Bajo tierra casi todo es roca:
 * si no hay un tile libre cerca, excava el de destino (lo convierte en su `pisoEquivalente` o en piso de tierra).
 */
export function cambiarDeNivel(actor: Entidad, cambio: -1 | 1): Tile | null {
	const cz = actor.posicion.cz + cambio;
	if (cz < 0) return null;
	const destino: PosicionLocal = { ...actor.posicion, cz };
	const tile = teletransportar(actor, destino);
	if (tile) return tile;
	const excavado = Mapa.obtenerTile(destino);
	if (excavado.actor) return null;
	excavado.terreno = EntidadFactory.obtenerDefinicion((excavado.terreno?.pisoEquivalente ?? 'dirt_floor') as IdEntidad);
	return teletransportar(actor, destino);
}

/** Una locación cercana, con a cuántos chunks está del actor. */
export type LocacionCercana = { locacion: Locacion; distancia: number };

/** Las locaciones de las regiones a `RADIO_DE_DEBUG` o menos del actor, de la más cercana a la más lejana (DBGM-2): en el subsuelo profundo, las de su nivel. */
export function locacionesCercanas(actor: Entidad): LocacionCercana[] {
	const region = regionDe(actor.posicion);
	const nivel = actor.posicion.cz > 1 ? actor.posicion.cz : 0;
	const cercanas: LocacionCercana[] = [];
	for (let rx = region.rx - RADIO_DE_DEBUG; rx <= region.rx + RADIO_DE_DEBUG; rx++) {
		for (let ry = region.ry - RADIO_DE_DEBUG; ry <= region.ry + RADIO_DE_DEBUG; ry++) {
			const locacion = locacionDeLaRegion(copiaDeRegion({ rx, ry, cz: nivel }));
			if (!locacion) continue;
			const distancia = Math.max(Math.abs(locacion.centro.cx - actor.posicion.cx), Math.abs(locacion.centro.cy - actor.posicion.cy));
			cercanas.push({ locacion, distancia });
		}
	}
	return cercanas.sort((a, b) => a.distancia - b.distancia);
}

/** El nombre de la locación con su variante, la conozca el jugador o no (VARI-3 de `specs/archivo/47-variantes-de-locaciones.md`). */
export function nombreReal({ tipo, variante }: Locacion): string {
	return (variante ?? tipo).nombre;
}

/** Si todavía se puede elegir con qué variante construirla (VARI-3). */
export function sePuedeElegirLaVariante({ region, tipo }: Locacion): boolean {
	return !!tipo.variantes && !RegionesConstruidas.estaConstruida(region);
}

/**
 * Lleva al actor al centro de la locación, construyéndola antes si hace falta (DBGM-2): con la variante sorteada o con esa (un id, o
 * `null` para la normal).
 */
export function irALaLocacion(actor: Entidad, locacion: Locacion, variante?: string | null): Tile | null {
	construirRegion(locacion.region, variante);
	return teletransportar(actor, locacion.centro);
}

/**
 * Agrega a la memoria del actor todos los tiles de los chunks a `RADIO_DE_REVELAR` o menos de su nivel, con el símbolo que
 * recordaría al verlos (DBGM-3), generándolos si hace falta. Recalcula su FOV: así la pantalla se redibuja entera.
 */
export function revelarMapa(actor: Entidad): void {
	const vision = actor.visionComp;
	if (!vision || !actor.posicion) return;
	vision.memoria ??= new MemoriaDeTiles();
	const { cx, cy, cz } = actor.posicion;
	for (let dx = -RADIO_DE_REVELAR; dx <= RADIO_DE_REVELAR; dx++) {
		for (let dy = -RADIO_DE_REVELAR; dy <= RADIO_DE_REVELAR; dy++) {
			const chunk: ChunkPos = { cx: cx + dx, cy: cy + dy, cz };
			Mapa.obtenerChunk(chunk).obtenerTiles().forEach((tile) => {
				// Como `recordar` en el FOV: lo de adentro de un cofre no se ve.
				const simbolo = (tile.itemVisible ?? tile.feature ?? tile.terreno)?.renderComp.simbolo;
				if (simbolo) vision.memoria.set(tile, simbolo);
			});
		}
	}
	actualizarVision(actor);
}

/**
 * Adelanta el reloj esas horas, entre 0 y `HORAS_MAXIMAS` (DBGM-5). Es un salto: cambian la luz, la fecha, el clima y la
 * temperatura, pero nadie actúa, no corren las necesidades ni los efectos y la cola de turnos no cambia.
 */
export function adelantarHoras(horas: number): void {
	const limitadas = Math.max(0, Math.min(HORAS_MAXIMAS, horas));
	Tiempo.avanzar(limitadas * MS_POR_HORA);
}

/** Adelanta el reloj hasta la próxima vez que sea esa hora en punto, de 0 a 23 (DBGM-5): si ya es esa hora, al día siguiente. */
export function adelantarHastaLaHora(hora: number): void {
	const actual = horaDelDia();
	let faltan = (((hora - actual) % 24) + 24) % 24;
	if (faltan < 1e-9) faltan = 24;
	Tiempo.avanzar(Math.round(faltan * MS_POR_HORA));
}

/** Dónde está el actor, en líneas para la consola (DBGM-7). */
export function dondeEsta(actor: Entidad): string[] {
	const posicion = actor.posicion;
	const { x, y, z } = obtenerGlobal(posicion);
	const region = regionDe(posicion);
	const locacion = locacionEn(posicion);
	const tiempo = tiempoDelCieloEn(posicion);
	return [
		`Chunk ${ posicion.cx }, ${ posicion.cy }, level ${ posicion.cz }; tile ${ posicion.tx }, ${ posicion.ty } (global ${ x }, ${ y }, ${ z }).`,
		`Region ${ region.rx }, ${ region.ry }; location: ${ locacion ? `${ nombreReal(locacion) } (level ${ locacion.nivel })` : 'none' }.`,
		`Biome: ${ biomaDelTile(posicion).nombre }; weather: ${ tiempo ? TIPOS_DE_TIEMPO[tiempo].nombre : 'underground' }; air ${ Math.round(temperaturaDelAire(posicion)) } °C.`,
		`Seed: ${ String(RNG.obtenerSemilla()) }.`,
	];
}
