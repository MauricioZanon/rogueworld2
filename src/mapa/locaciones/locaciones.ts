import { DatosLocacion } from '../../datos/esquemas/locaciones';
import { EventManager } from '../../utils/event-manager/eventManager';
import RNG from '../../utils/RNG/RNG';
import { biomaDeLaZona } from '../biomas/biomas';
import { RegistroDeBiomas } from '../biomas/RegistroDeBiomas';
import { poblar } from '../fauna/Fauna';
import { ChunkPos, obtenerGlobal, PosicionLocal } from '../Posicion';
import { RegionesConstruidas } from '../regionesConstruidas';
import { FABRICAS } from './fabricas';
import { claveDeRegion, primerChunkDe, regionDe, RegionPos } from './regiones';
import { RegistroDeLocaciones } from './RegistroDeLocaciones';

/**
 * Las locaciones del mundo (spec `specs/archivo/locaciones-procedurales.md`): qué locación tiene cada región (sale de la semilla, sin consumir el
 * `RNG`) y cuándo se construye (al acercarse el jugador, con una secuencia de azar propia de la región).
 */

/** El canal de `RNG.getAleatorioDePosicion` de las locaciones: independiente del fondo (0), los recursos (1) y la fauna (2). */
export const CANAL_DE_LOCACIONES = 3;
/** La chance de que una región (que no es la del inicio ni una de las fijas) tenga una locación. */
export const CHANCE_DE_LOCACION = 0.7;
/** Cada cuántos chunks del inicio sube un nivel. */
export const CHUNKS_POR_NIVEL = 6;
export const NIVEL_MAXIMO_DE_LOCACION = 5;
/**
 * Las regiones cuyo centro está a esta distancia o menos del chunk del jugador (Chebyshev, en x e y) se construyen: dos más
 * que la zona activa, así que la superficie de una locación (a `ALCANCE_EN_SUPERFICIE` tiles de su centro, menos de un chunk)
 * queda fuera de ella al construirse (LOCG-3).
 */
export const RADIO_DE_LOCACIONES = EventManager.RADIO_DE_SIMULACION + 2;
/** Hasta dónde llega lo que una fábrica construye en la superficie, en tiles desde el centro (LOCG-4). */
export const ALCANCE_EN_SUPERFICIE = 15;
/** Entre qué tiles de su chunk está el centro de una locación: lejos del borde. */
const TILE_MINIMO_DEL_CENTRO = 6;
const TILE_MAXIMO_DEL_CENTRO = 18;

/**
 * Las del inicio: siempre en el mismo lugar (las de antes de este punto y la aldea al este, ALD-1 de
 * `specs/archivo/aldeas-npc-y-comercio.md`), con nivel 1.
 */
export const LOCACIONES_DEL_INICIO: readonly { tipo: string, centro: PosicionLocal }[] = [
	{ tipo: 'goblin_cave', centro: { cx: 0, cy: -4, cz: 0, tx: 0, ty: 0 } },
	{ tipo: 'old_dungeon', centro: { cx: 0, cy: 4, cz: 0, tx: 12, ty: 12 } },
	{ tipo: 'graveyard', centro: { cx: -4, cy: 0, cz: 0, tx: 12, ty: 12 } },
	{ tipo: 'village', centro: { cx: 4, cy: 0, cz: 0, tx: 12, ty: 12 } },
];

/** La locación de una región: qué tipo, dónde está su centro (en la superficie), a cuántos chunks del inicio y con qué nivel. */
export type Locacion = Readonly<{
	region: RegionPos,
	tipo: DatosLocacion,
	centro: PosicionLocal,
	distancia: number,
	nivel: number,
	/** Si es una de `LOCACIONES_DEL_INICIO`. */
	fija: boolean,
}>;

/** LOCR-3. */
export function nivelPorDistancia(distancia: number): number {
	return Math.min(NIVEL_MAXIMO_DE_LOCACION, 1 + Math.floor(distancia / CHUNKS_POR_NIVEL));
}

/** Los números de la región, uno por pregunta. */
enum Tirada { HAY, TIPO, CHUNK_X, CHUNK_Y, TILE_X, TILE_Y }

function tirada({ rx, ry }: RegionPos, cual: Tirada): number {
	return RNG.getAleatorioDePosicion((rx * 8) + cual, ry, 0, CANAL_DE_LOCACIONES);
}

/** Lo ya calculado, por región: vale mientras no cambien la semilla ni los datos. */
let cache = new Map<string, Locacion | null>();
let claveDeCache = '';

/**
 * La locación de la región (LOCR-2), o `null`: la del inicio no tiene; las fijas, la suya; las demás, con la chance
 * `CHANCE_DE_LOCACION`, un tipo por su peso entre los que aceptan el bioma de la zona de su centro y su distancia. No consume
 * el `RNG` y da siempre lo mismo.
 */
export function locacionDeLaRegion(region: RegionPos): Locacion | null {
	const vigente = `${ RNG.obtenerSemilla() }|${ RegistroDeLocaciones.version }|${ RegistroDeBiomas.version }`;
	if (vigente !== claveDeCache) {
		cache = new Map();
		claveDeCache = vigente;
	}
	const clave = claveDeRegion(region);
	if (!cache.has(clave)) cache.set(clave, calcular(region));
	return cache.get(clave);
}

function calcular(region: RegionPos): Locacion | null {
	const { rx, ry } = region;
	if (rx === 0 && ry === 0) return null;
	const fija = LOCACIONES_DEL_INICIO.find(({ centro }) => {
		const suya = regionDe(centro);
		return suya.rx === rx && suya.ry === ry;
	});
	if (fija) return crear(region, RegistroDeLocaciones.obtener(fija.tipo), fija.centro, true);
	if (tirada(region, Tirada.HAY) >= CHANCE_DE_LOCACION) return null;
	const primero = primerChunkDe(region);
	const entre = (minimo: number, cantidad: number, valor: number): number => minimo + Math.floor(valor * cantidad);
	const centro: PosicionLocal = {
		cx: primero.cx + entre(1, 2, tirada(region, Tirada.CHUNK_X)),
		cy: primero.cy + entre(1, 2, tirada(region, Tirada.CHUNK_Y)),
		cz: 0,
		tx: entre(TILE_MINIMO_DEL_CENTRO, TILE_MAXIMO_DEL_CENTRO - TILE_MINIMO_DEL_CENTRO + 1, tirada(region, Tirada.TILE_X)),
		ty: entre(TILE_MINIMO_DEL_CENTRO, TILE_MAXIMO_DEL_CENTRO - TILE_MINIMO_DEL_CENTRO + 1, tirada(region, Tirada.TILE_Y)),
	};
	const distancia = distanciaAlInicio(centro);
	const bioma = biomaDeLaZona(centro).id;
	const candidatos = RegistroDeLocaciones.todos().filter((tipo) => (
		(!tipo.biomas || tipo.biomas.includes(bioma))
		&& distancia >= (tipo.distancia?.min ?? 0)
		&& distancia <= (tipo.distancia?.max ?? Infinity)
	));
	if (!candidatos.length) return null;
	return crear(region, porPeso(candidatos, tirada(region, Tirada.TIPO)), centro, false);
}

function crear(region: RegionPos, tipo: DatosLocacion, centro: PosicionLocal, fija: boolean): Locacion {
	const distancia = distanciaAlInicio(centro);
	return Object.freeze({
		region: Object.freeze({ ...region }),
		tipo,
		centro: Object.freeze({ ...centro }),
		distancia,
		nivel: fija ? 1 : nivelPorDistancia(distancia),
		fija,
	});
}

function distanciaAlInicio({ cx, cy }: Pick<ChunkPos, 'cx' | 'cy'>): number {
	return Math.max(Math.abs(cx), Math.abs(cy));
}

/** El tipo que le toca a `valor` (entre 0 y 1) según los pesos. */
function porPeso(tipos: DatosLocacion[], valor: number): DatosLocacion {
	const total = tipos.reduce((suma, tipo) => suma + tipo.peso, 0);
	let acumulado = 0;
	for (const tipo of tipos) {
		acumulado += tipo.peso / total;
		if (valor < acumulado) return tipo;
	}
	return tipos[tipos.length - 1];
}

/**
 * Construye la locación de la región, si no se construyó ya (LOCG-2): la marca antes (también si no tiene) y llama a la
 * fábrica de su tipo con una copia del centro y su nivel, dentro de la secuencia de azar de la región.
 */
export function construirRegion(region: RegionPos): void {
	if (RegionesConstruidas.estaConstruida(region)) return;
	RegionesConstruidas.marcar(region);
	const locacion = locacionDeLaRegion(region);
	if (!locacion) return;
	RNG.conSecuencia(`locacion ${ claveDeRegion(region) }`, () => {
		FABRICAS[locacion.tipo.fabrica]({ centro: { ...locacion.centro }, nivel: locacion.nivel });
	});
}

/** Construye las regiones de las locaciones del inicio. */
export function construirLasDelInicio(): void {
	LOCACIONES_DEL_INICIO.forEach(({ centro }) => construirRegion(regionDe(centro)));
}

/**
 * Construye las regiones cuyo centro está a `RADIO_DE_LOCACIONES` chunks o menos de ese (en x e y, de cualquier nivel), y
 * marca las que no tienen locación (LOCG-3).
 */
export function construirCerca(centro: ChunkPos): void {
	const desde = regionDe({ cx: centro.cx - RADIO_DE_LOCACIONES, cy: centro.cy - RADIO_DE_LOCACIONES });
	const hasta = regionDe({ cx: centro.cx + RADIO_DE_LOCACIONES, cy: centro.cy + RADIO_DE_LOCACIONES });
	for (let rx = desde.rx; rx <= hasta.rx; rx++) {
		for (let ry = desde.ry; ry <= hasta.ry; ry++) {
			const region = { rx, ry };
			if (RegionesConstruidas.estaConstruida(region)) continue;
			const locacion = locacionDeLaRegion(region);
			const cerca = locacion && Math.max(Math.abs(locacion.centro.cx - centro.cx), Math.abs(locacion.centro.cy - centro.cy)) <= RADIO_DE_LOCACIONES;
			if (!locacion || cerca) construirRegion(region);
		}
	}
}

/**
 * El poblador de la partida (LOCG-3, que usa el `EventManager`): primero construye las locaciones cercanas al jugador y después
 * puebla la fauna de los chunks de la zona activa (así ningún animal queda adentro de una pared nueva).
 */
export function poblarMundo(chunks: ChunkPos[], centro: ChunkPos): void {
	construirCerca(centro);
	poblar(chunks);
}

/**
 * La locación en cuyo `radio` está la posición (LOCI-1): de su región o de una vecina, con el centro a `radio` tiles o menos
 * (Chebyshev, en x e y, en cualquier nivel); si hay varias, la más cercana. `null` si no hay ninguna.
 */
export function locacionEn(posicion: PosicionLocal): Locacion | null {
	const { x, y } = obtenerGlobal(posicion);
	const region = regionDe(posicion);
	let mejor: Locacion | null = null;
	let distanciaMejor = Infinity;
	for (let rx = region.rx - 1; rx <= region.rx + 1; rx++) {
		for (let ry = region.ry - 1; ry <= region.ry + 1; ry++) {
			const locacion = locacionDeLaRegion({ rx, ry });
			if (!locacion) continue;
			const centro = obtenerGlobal(locacion.centro);
			const distancia = Math.max(Math.abs(centro.x - x), Math.abs(centro.y - y));
			if (distancia <= locacion.tipo.radio && distancia < distanciaMejor) {
				mejor = locacion;
				distanciaMejor = distancia;
			}
		}
	}
	return mejor;
}
