import { radioDeLuz } from '../../entidades/luces';
import { TAMAÑO_CHUNK } from '../../mapa/Chunk';
import { FuentesDeLuz, RADIO_MAXIMO_DE_LUZ } from '../../mapa/fuentesDeLuz';
import Mapa from '../../mapa/Mapa';
import { tipoDelCieloEn } from '../../mapa/meteorologia/meteorologia';
import { PosicionGlobal, PosicionLocal, obtenerGlobal, obtenerLocal } from '../../mapa/Posicion';
import Tile from '../../mapa/Tile';
import { Tiempo } from '../tiempo/Tiempo';
import { hayLineaDeVisionGlobal } from './lineaDeVision';

/**
 * La luz (spec `specs/archivo/16-luz-y-fuego.md`, punto 2). Un tile está iluminado o no: lo ilumina la luz natural (en la superficie,
 * de día) o una fuente de luz que lo alcanza (una feature como la fogata, o un actor con una luz encendida). Lo que no
 * está iluminado no se ve, salvo de cerca (`visionEnLaOscuridad`, ver `FOV.ts`). El brillo de cada tile solo sirve
 * para dibujarlo.
 */

/** Con la luz natural en este valor o más, la superficie está iluminada: de día, de 5:30 a 20:30 aproximadamente. */
export const UMBRAL_DE_LUZ = 0.2;
/** El brillo con que se dibuja lo que se ve a oscuras, solo por estar cerca. */
export const BRILLO_EN_LA_OSCURIDAD = 0.3;
/** El brillo en el borde del radio de una fuente: al lado de ella es 1, y baja hasta este valor. */
export const BRILLO_EN_EL_BORDE = 0.4;

/** Una fuente de luz: dónde está y hasta cuántos tiles ilumina. */
export type Fuente = { origen: PosicionGlobal; radio: number };

/** Cuánta luz natural hay en un nivel, de 0 a 1. */
export type LuzNaturalPorNivel = (z: number) => number;

/** La de siempre: la de `Tiempo` en la superficie (`z` 0); bajo tierra, ninguna. */
const LUZ_NATURAL_DEL_MUNDO: LuzNaturalPorNivel = (z) => (z > 0 ? 0 : Tiempo.obtenerLuzNatural());
let luzNaturalPorNivel = LUZ_NATURAL_DEL_MUNDO;

/**
 * Cambia de dónde sale la luz natural de cada nivel; `null` vuelve a la del mundo. Para los tests que arman su mapa
 * bajo tierra y no son de la luz (como `usarAlmacen` para el guardado).
 */
export function usarLuzNatural(luz: LuzNaturalPorNivel | null): void {
	luzNaturalPorNivel = luz ?? LUZ_NATURAL_DEL_MUNDO;
}

/** La luz natural del nivel, sin el tiempo que hace: la de `Tiempo` en la superficie; bajo tierra, ninguna. */
export function luzNatural(z: number): number {
	return luzNaturalPorNivel(z);
}

/**
 * La luz natural que llega a esa posición: la de su nivel por la parte que deja pasar el tiempo que hace ahí (`luz` en
 * `TIPOS_DE_TIEMPO`). De día solo baja el brillo; con el cielo cerrado, amanece un poco más tarde y anochece antes. La
 * que fijan los tests (`usarLuzNatural`) no depende del tiempo. Un techo no la cambia.
 */
export function luzNaturalEn(posicion: PosicionLocal): number {
	const natural = luzNatural(posicion.cz);
	if (natural === 0 || luzNaturalPorNivel !== LUZ_NATURAL_DEL_MUNDO) return natural;
	return natural * (tipoDelCieloEn(posicion)?.luz ?? 1);
}

/** Si la luz natural ilumina esa posición (en la superficie, de día). */
export function hayLuzNatural(posicion: PosicionLocal): boolean {
	return luzNaturalEn(posicion) >= UMBRAL_DE_LUZ;
}

/**
 * Las fuentes de luz que pueden iluminar algún tile a `alcance` tiles (Chebyshev) o menos de la posición, en su nivel:
 * las features y los terrenos de luz de los chunks cercanos y los actores con una luz encendida que siguen en el mapa.
 */
export function fuentesCerca(posicion: PosicionLocal, alcance: number): Fuente[] {
	const centro = obtenerGlobal(posicion);
	const fuentes: Fuente[] = [];
	const llegaA = (origen: PosicionGlobal, radio: number): boolean => (
		origen.z === centro.z && Math.max(Math.abs(origen.x - centro.x), Math.abs(origen.y - centro.y)) <= alcance + radio
	);
	const chunks = Math.ceil((alcance + RADIO_MAXIMO_DE_LUZ) / TAMAÑO_CHUNK);
	for (let dx = -chunks; dx <= chunks; dx++) {
		for (let dy = -chunks; dy <= chunks; dy++) {
			for (const tile of FuentesDeLuz.tilesEn({ cx: posicion.cx + dx, cy: posicion.cy + dy, cz: posicion.cz })) {
				const origen = obtenerGlobal(tile.posicion);
				const radio = FuentesDeLuz.radioDelTile(tile);
				if (radio > 0 && llegaA(origen, radio)) fuentes.push({ origen, radio });
			}
		}
	}
	for (const actor of FuentesDeLuz.obtenerPortadores()) {
		if (!actor.posicion || Mapa.obtenerTile(actor.posicion).actor !== actor) continue;
		const origen = obtenerGlobal(actor.posicion);
		const radio = radioDeLuz(actor);
		if (radio > 0 && llegaA(origen, radio)) fuentes.push({ origen, radio });
	}
	return fuentes;
}

/**
 * La distancia (euclídea) a la que la fuente alcanza la posición, si la alcanza: a su radio o menos (redondeado a medio
 * tile) y con línea de visión. Si no, `null`.
 */
function alcanza({ origen, radio }: Fuente, destino: PosicionGlobal): number | null {
	if (origen.z !== destino.z) return null;
	const distancia = Math.hypot(destino.x - origen.x, destino.y - origen.y);
	if (distancia > radio + 0.5) return null;
	return hayLineaDeVisionGlobal(origen, destino) ? distancia : null;
}

/** El brillo de una fuente a esa distancia: 1 al lado de ella y `BRILLO_EN_EL_BORDE` en su radio. */
function brilloA(distancia: number, radio: number): number {
	return 1 - ((1 - BRILLO_EN_EL_BORDE) * Math.min(1, distancia / radio));
}

/** El brillo de cada tile al que llega alguna de las fuentes (el mayor de los que recibe). */
export function iluminar(fuentes: Fuente[]): Map<Tile, number> {
	const brillos = new Map<Tile, number>();
	for (const fuente of fuentes) {
		const { origen, radio } = fuente;
		for (let dx = -radio; dx <= radio; dx++) {
			for (let dy = -radio; dy <= radio; dy++) {
				const destino = { x: origen.x + dx, y: origen.y + dy, z: origen.z };
				const distancia = alcanza(fuente, destino);
				if (distancia === null) continue;
				const tile = Mapa.obtenerTile(obtenerLocal(destino));
				brillos.set(tile, Math.max(brillos.get(tile) ?? 0, brilloA(distancia, radio)));
			}
		}
	}
	return brillos;
}

/** Si alguna fuente alcanza cada tile, calculado desde el último cambio de las fuentes (`FuentesDeLuz.obtenerVersion`). */
const iluminados = new Map<Tile, boolean>();
let versionDeLaCache = -1;

/**
 * Si el tile está iluminado (LUZ-1): la luz natural que le llega alcanza el umbral, o lo alcanza alguna fuente. Lo
 * de las fuentes se guarda hasta que cambian: lo consultan los NPC al buscar enemigos, muchas veces por turno.
 */
export function estaIluminado(tile: Tile): boolean {
	if (hayLuzNatural(tile.posicion)) return true;
	const destino = obtenerGlobal(tile.posicion);
	const version = FuentesDeLuz.obtenerVersion();
	if (version !== versionDeLaCache) {
		iluminados.clear();
		versionDeLaCache = version;
	}
	let resultado = iluminados.get(tile);
	if (resultado === undefined) {
		resultado = fuentesCerca(tile.posicion, 0).some((fuente) => alcanza(fuente, destino) !== null);
		iluminados.set(tile, resultado);
	}
	return resultado;
}
