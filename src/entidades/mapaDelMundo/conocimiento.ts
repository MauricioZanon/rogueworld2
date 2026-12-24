import { Locacion, locacionDeLaRegion } from '../../mapa/locaciones/locaciones';
import { claveDeRegion, copiaDeRegion, regionDe, RegionPos } from '../../mapa/locaciones/regiones';
import Mapa from '../../mapa/Mapa';
import { ChunkPos, obtenerGlobal, obtenerLocal, toString } from '../../mapa/Posicion';
import { Tiempo } from '../../utils/tiempo/Tiempo';
import Definiciones from '../Definiciones';
import type Entidad from '../Entidad';
import { DIAS_PARA_RESUMIR_MEMORIA, EscalerasVistas, MemoriaDeTiles, resumenVacio } from '../vision/memoria';
import { claveDeChunk } from './descubiertos';
import { presentacionDe } from './variantes';

/**
 * Lo que el jugador conoce del mundo (spec `specs/archivo/33-mapa-del-mundo.md`, punto 2): los chunks que exploró y las locaciones que visitó salen de
 * la memoria del FOV (`visionComp.memoria`, que ya se guarda) y de su resumen (`visionComp.resumen`, spec
 * `specs/archivo/52-partidas-largas.md`, punto 2); las de oídas, de sus rumores (`actor.rumores`). Nada de esto consume el `RNG` ni
 * genera chunks, ni depende de que estén cargados.
 */

const MS_POR_DIA = 24 * 60 * 60 * 1000;

/** A cuántos tiles del centro de una locación (Chebyshev, en la superficie) tiene que haber visto algo para conocerla. */
export const RADIO_PARA_DESCUBRIR = 6;

export type EstadoDeLocacion = 'visitada' | 'rumor';
export type LocacionConocida = { locacion: Locacion, estado: EstadoDeLocacion };

export { claveDeChunk };

/**
 * Los chunks de ese nivel de los que el actor recuerda algún tile o que tiene resumidos, por clave (`claveDeChunk`), con
 * cuántos tiles (MAPC-1).
 */
export function chunksExplorados(actor: Entidad, cz: number): Map<string, number> {
	const explorados = new Map<string, number>();
	actor.visionComp?.resumen?.chunks.forEach((chunk) => {
		if (chunk.cz === cz) explorados.set(claveDeChunk(chunk), chunk.tiles);
	});
	actor.visionComp?.memoria?.chunksRecordados().forEach(({ posicion, cantidad }) => {
		if (posicion.cz === cz) explorados.set(claveDeChunk(posicion), cantidad);
	});
	return explorados;
}

/**
 * Las escaleras que el actor encontró en cada chunk de ese nivel (SUU-2 de `specs/archivo/63-subsuelo-profundo.md`), por `claveDeChunk`: las que
 * recuerda, por su símbolo, o las que anotó al resumir el chunk. Solo los chunks con alguna.
 */
export function escalerasConocidas(actor: Entidad, cz: number): Map<string, EscalerasVistas> {
	const conocidas = new Map<string, EscalerasVistas>();
	const anotar = (chunk: ChunkPos, { bajada, subida }: EscalerasVistas): void => {
		if (!bajada && !subida) return;
		const clave = claveDeChunk(chunk);
		conocidas.set(clave, { ...conocidas.get(clave), ...(bajada ? { bajada } : {}), ...(subida ? { subida } : {}) });
	};
	const { memoria, resumen } = actor.visionComp ?? {};
	resumen?.chunks.forEach((chunk) => {
		if (chunk.cz === cz) anotar(chunk, chunk);
	});
	memoria?.chunksRecordados().forEach(({ posicion }) => {
		if (posicion.cz === cz) anotar(posicion, escalerasQueRecuerda(memoria, posicion));
	});
	return conocidas;
}

function escalerasQueRecuerda(memoria: MemoriaDeTiles, chunk: ChunkPos): EscalerasVistas {
	const recuerda = (escalera: 'downstairs' | 'upstairs'): boolean => (
		memoria.recuerdaElSimbolo(chunk, Definiciones.obtener(escalera).renderComp.simbolo)
	);
	return { ...(recuerda('downstairs') ? { bajada: true } : {}), ...(recuerda('upstairs') ? { subida: true } : {}) };
}

/** Si el actor ya estuvo en el subsuelo profundo (SUD-3 de la misma spec): si conoce algo del nivel 2 para abajo. */
export function estuvoEnLoProfundo(actor: Entidad): boolean {
	const { memoria, resumen } = actor.visionComp ?? {};
	return !!memoria?.chunksRecordados().some(({ posicion }) => posicion.cz > 1) || [...resumen?.chunks.values() ?? []].some(({ cz }) => cz > 1);
}

/** Si el actor recuerda algún tile del chunk, o lo tiene resumido (MAPC-1, PLE-1). Solo mira su memoria: no mira el mapa. */
export function estaExplorado(actor: Entidad, chunk: ChunkPos): boolean {
	const vision = actor.visionComp;
	return !!vision?.memoria?.recuerdaElChunk(chunk) || !!vision?.resumen?.chunks.has(toString(chunk));
}

/**
 * Si el actor recuerda algún tile del nivel de la locación (la superficie, salvo en las del subsuelo) a `RADIO_PARA_DESCUBRIR` tiles o menos del centro de la locación (MAPC-2),
 * o la visitó en un chunk que ya resumió (PLE-3). No genera chunks.
 */
export function fueVisitada(actor: Entidad, locacion: Locacion): boolean {
	const vision = actor.visionComp;
	if (vision?.resumen?.visitadas.has(claveDeRegion(locacion.region))) return true;
	const memoria = vision?.memoria;
	if (!memoria?.size) return false;
	const centro = obtenerGlobal(locacion.centro);
	for (let dx = -RADIO_PARA_DESCUBRIR; dx <= RADIO_PARA_DESCUBRIR; dx++) {
		for (let dy = -RADIO_PARA_DESCUBRIR; dy <= RADIO_PARA_DESCUBRIR; dy++) {
			if (memoria.has(obtenerLocal({ x: centro.x + dx, y: centro.y + dy, z: centro.z }))) return true;
		}
	}
	return false;
}

/**
 * Resume la memoria del actor (PLE-2, PLE-3): de cada chunk del que no vio nada en `DIAS_PARA_RESUMIR_MEMORIA` días y que no
 * está a `Mapa.RADIO_DE_CARGA` chunks o menos de él (lo que puede tener en pantalla), olvida cada tile y guarda solo que lo
 * exploró y cuántos tiles recordaba. Antes, anota las locaciones que visitó cerca: siguen visitadas. Devuelve cuántos
 * chunks resumió. No genera chunks.
 */
export function resumirMemoria(actor: Entidad, ahora = Tiempo.obtenerTranscurrido()): number {
	const vision = actor.visionComp;
	const memoria = vision?.memoria;
	if (!memoria?.size) return 0;
	const limite = ahora - (DIAS_PARA_RESUMIR_MEMORIA * MS_POR_DIA);
	const viejos = memoria.chunksRecordados().filter(({ posicion, visto }) => visto <= limite && !estaCerca(actor, posicion));
	if (!viejos.length) return 0;
	vision.resumen ??= resumenVacio();
	for (const { posicion, cantidad } of viejos) {
		if (posicion.cz !== 1) anotarVisitadasCerca(actor, posicion);
		const clave = toString(posicion);
		const anterior = vision.resumen.chunks.get(clave)?.tiles ?? 0;
		vision.resumen.chunks.set(clave, {
			...posicion, ...vision.resumen.chunks.get(clave), ...escalerasQueRecuerda(memoria, posicion), tiles: Math.max(anterior, cantidad),
		});
		memoria.olvidarChunk(posicion);
	}
	return viejos.length;
}

function estaCerca(actor: Entidad, chunk: ChunkPos): boolean {
	const posicion = actor.posicion;
	if (!posicion || posicion.cz !== chunk.cz) return false;
	return Math.max(Math.abs(posicion.cx - chunk.cx), Math.abs(posicion.cy - chunk.cy)) <= Mapa.RADIO_DE_CARGA;
}

/** Las locaciones de las regiones del chunk y de sus vecinos que el actor visitó, al resumen: un chunk resumido no las borra. */
function anotarVisitadasCerca(actor: Entidad, chunk: ChunkPos): void {
	const visitadas = actor.visionComp.resumen.visitadas;
	const revisadas = new Set<string>();
	for (let dx = -1; dx <= 1; dx++) {
		for (let dy = -1; dy <= 1; dy++) {
			const region = copiaDeRegion({ ...regionDe({ cx: chunk.cx + dx, cy: chunk.cy + dy }), cz: chunk.cz });
			const clave = claveDeRegion(region);
			if (revisadas.has(clave) || visitadas.has(clave)) continue;
			revisadas.add(clave);
			const locacion = locacionDeLaRegion(region);
			if (locacion && fueVisitada(actor, locacion)) visitadas.set(clave, region);
		}
	}
}

/** Si el actor oyó hablar de la locación de esa región. */
export function oyoHablarDe(actor: Entidad, region: RegionPos): boolean {
	const clave = claveDeRegion(region);
	return !!actor.rumores?.some((otra) => claveDeRegion(otra) === clave);
}

/** Agrega la región a los rumores del actor, si no estaba. Devuelve si la agregó. */
export function anotarRumor(actor: Entidad, region: RegionPos): boolean {
	if (oyoHablarDe(actor, region)) return false;
	actor.rumores = [...(actor.rumores ?? []), { rx: region.rx, ry: region.ry }];
	return true;
}

/**
 * Las locaciones que el actor conoce (MAPC-4): las visitadas (buscadas en las regiones de los chunks explorados de la
 * superficie y del subsuelo profundo) y después las de oídas que no visitó, sin repetir.
 */
export function locacionesConocidas(actor: Entidad): LocacionConocida[] {
	const conocidas: LocacionConocida[] = [];
	const vistas = new Set<string>();
	const regiones = new Map<string, RegionPos>();
	actor.visionComp?.memoria?.chunksRecordados().forEach(({ posicion }) => {
		if (posicion.cz === 1) return;
		const region = copiaDeRegion({ ...regionDe(posicion), cz: posicion.cz });
		regiones.set(claveDeRegion(region), region);
	});
	actor.visionComp?.resumen?.visitadas.forEach((region, clave) => regiones.set(clave, region));
	regiones.forEach((region, clave) => {
		const locacion = locacionDeLaRegion(region);
		if (locacion && fueVisitada(actor, locacion)) {
			conocidas.push({ locacion, estado: 'visitada' });
			vistas.add(clave);
		}
	});
	actor.rumores?.forEach((region) => {
		const clave = claveDeRegion(region);
		const locacion = locacionDeLaRegion(region);
		if (!locacion || vistas.has(clave)) return;
		conocidas.push({ locacion, estado: 'rumor' });
		vistas.add(clave);
	});
	return conocidas;
}

/** Si el actor conoce la locación, visitada o de oídas. */
export function conoceLaLocacion(actor: Entidad, locacion: Locacion): boolean {
	return oyoHablarDe(actor, locacion.region) || fueVisitada(actor, locacion);
}

/** Cuántas locaciones de una entrada de la enciclopedia conoce el actor: en cuántas estuvo y de cuántas más oyó hablar. */
export type LocacionesDeLaEntrada = { visitadas: number, rumores: number };

/**
 * Las entradas de la pestaña Places de la enciclopedia: las locaciones que conoce (`locacionesConocidas`), por el id con que
 * se le muestran (`presentacionDe`: el de la variante, si sabe cuál es; si no, el de su tipo), con cuántas de cada una.
 */
export function entradasDeLocaciones(actor: Entidad | null): Map<string, LocacionesDeLaEntrada> {
	const entradas = new Map<string, LocacionesDeLaEntrada>();
	if (!actor) return entradas;
	locacionesConocidas(actor).forEach(({ locacion, estado }) => {
		const { id } = presentacionDe(locacion, actor);
		const entrada = entradas.get(id) ?? { visitadas: 0, rumores: 0 };
		if (estado === 'visitada') entrada.visitadas++;
		else entrada.rumores++;
		entradas.set(id, entrada);
	});
	return entradas;
}
