import { CAMPOS_DEL_CLIMA, CAMPOS_DEL_CLIMA_DEL_SUBSUELO, CampoDelClima, DatosBioma } from '../../datos/esquemas/biomas';
import RNG from '../../utils/RNG/RNG';
import { TAMAÑO_CHUNK } from '../Chunk';
import { ChunkPos, obtenerGlobal, PosicionLocal } from '../Posicion';
import { Clima, climaDelSubsuelo, climaEn, PASO_DE_LA_REJILLA } from './clima';
import { RegistroDeBiomas } from './RegistroDeBiomas';

/**
 * El bioma de cada lugar de la superficie (spec `specs/archivo/29-biomas.md`, BIOC-3 y BIOC-4): el primero de `biomas.json` que acepta su
 * clima. El de la zona es el del clima del lugar; el del tile, que elige el terreno, mueve un poco el clima de cada tile,
 * así que el borde entre dos biomas es irregular (con manchas de uno en el otro) y, pegado a él, los tiles se mezclan. Un
 * bioma con `cercaDe` (la costa) además tiene que estar cerca de un lugar de otro (un lago): el clima de la costa sin un
 * lago cerca es de otro bioma. Nada de esto consume el `RNG`.
 */

/** Un lugar de la superficie, en coordenadas globales. */
export interface Lugar {
	x: number;
	y: number;
}

/**
 * Cuánto mueve el clima un ruido suave de alta frecuencia (`FRECUENCIA_DE_LA_MEZCLA`): el borde serpentea y deja manchas de
 * algunos tiles. Con uno por tile (sal y pimienta), las zonas en que el clima queda cerca de un umbral se veían como ruido.
 * Va en proporción a cuánto cambia el clima de un tile al siguiente (`RUIDO_DEL_CLIMA`): con un clima más suave, el mismo
 * margen abarcaría más tiles y las manchas del borde llegarían lejos de él.
 */
const MEZCLA_SUAVE = 0.01;
/** Cuánto lo mueve, además, un número propio de cada tile: el borde no es una línea limpia. */
const MEZCLA_POR_TILE = 0.004;
/** Hasta cuánto se mueve, en total, cada campo del clima de un tile para elegir su bioma. */
export const MEZCLA = MEZCLA_SUAVE + MEZCLA_POR_TILE;
/** La frecuencia del ruido suave de la mezcla: manchas de unos 10 tiles. */
const FRECUENCIA_DE_LA_MEZCLA = 0.08;
/** Los canales de `RNG.getRuidoSuave` de la mezcla, uno por campo: los del clima son 1, 2 y 3. */
const CANALES_DE_MEZCLA_SUAVE: Record<CampoDelClima, number> = { altitud: 4, temperatura: 5, humedad: 6 };
/**
 * Los canales de `RNG.getAleatorioDePosicion` de la mezcla por tile, uno por campo: independientes del fondo (0), los
 * recursos (1) y la fauna (2).
 */
const CANALES_DE_MEZCLA_POR_TILE: Record<CampoDelClima, number> = { altitud: 3, temperatura: 4, humedad: 5 };

/**
 * Cuántos tiles mueve, en el bioma del tile, la distancia de `cercaDe`: un ruido suave (`FRECUENCIA_DE_LA_MEZCLA`, canal
 * `CANAL_DE_DISTANCIA_SUAVE`) y un número por tile (`CANAL_DE_DISTANCIA_POR_TILE`). Así el borde de la costa del lado
 * de tierra serpentea como los del clima, en vez de seguir la orilla a una distancia fija.
 */
const DISTANCIA_SUAVE = 4;
const DISTANCIA_POR_TILE = 1.5;
/** El canal de `RNG.getRuidoSuave` de la distancia: los del clima son 1 a 3, los de la mezcla 4 a 6 y los del tiempo, 7 y 8. */
const CANAL_DE_DISTANCIA_SUAVE = 9;
/** El canal de `RNG.getAleatorioDePosicion` de la distancia. */
const CANAL_DE_DISTANCIA_POR_TILE = 6;

/** Si el clima está en todos los rangos del bioma (`min` incluido, `max` excluido). Sin `clima`, acepta todo. */
export function aceptaElClima(bioma: DatosBioma, clima: Clima): boolean {
	return CAMPOS_DEL_CLIMA.every((campo) => enElRango(bioma.clima?.[campo], clima[campo]));
}

function enElRango(rango: { min?: number, max?: number } | undefined, valor: number): boolean {
	return !rango || ((rango.min === undefined || valor >= rango.min) && (rango.max === undefined || valor < rango.max));
}

/** Si el bioma del subsuelo está en ese nivel. */
export function estaEnElNivel({ profundidad }: Pick<DatosBioma, 'profundidad'>, cz: number): boolean {
	return !!profundidad && cz >= profundidad.min && cz <= profundidad.max;
}

/**
 * El bioma de un lugar del subsuelo (SUB-1 de `specs/archivo/63-subsuelo-profundo.md`): el primero de los que están en su nivel que acepta el
 * clima del subsuelo o, si ninguno lo acepta, el último de ese nivel. Más abajo del último nivel, los del último. Lanza `No hay biomas del subsuelo`
 * si no hay ninguno.
 */
export function biomaDelSubsuelo(posicion: PosicionLocal): DatosBioma {
	const { x, y, z } = obtenerGlobal(posicion);
	return biomaDelSubsueloEn(x, y, z);
}

/** `biomaDelSubsuelo` con la posición global. */
export function biomaDelSubsueloEn(x: number, y: number, cz: number): DatosBioma {
	const candidatos = biomasDelNivel(cz);
	if (candidatos.length === 1) return candidatos[0];
	const clima = climaDelSubsuelo(x, y, cz);
	return candidatos.find((bioma) => CAMPOS_DEL_CLIMA_DEL_SUBSUELO.every((campo) => enElRango(bioma.clima?.[campo], clima[campo])))
		?? candidatos[candidatos.length - 1];
}

/** Los biomas de cada nivel del subsuelo, cacheados por la versión del registro: se piden en cada tile que se genera. */
const porNivel: { version: number, biomas: Map<number, readonly DatosBioma[]> } = { version: -1, biomas: new Map() };

function biomasDelNivel(cz: number): readonly DatosBioma[] {
	if (porNivel.version !== RegistroDeBiomas.version) {
		porNivel.version = RegistroDeBiomas.version;
		porNivel.biomas.clear();
	}
	let biomas = porNivel.biomas.get(cz);
	if (!biomas) {
		const nivel = Math.min(cz, Math.max(...RegistroDeBiomas.delSubsuelo().map(({ profundidad }) => profundidad.max)));
		biomas = RegistroDeBiomas.delSubsuelo().filter((bioma) => estaEnElNivel(bioma, nivel));
		if (!biomas.length) throw new Error('No hay biomas del subsuelo cargados');
		porNivel.biomas.set(cz, biomas);
	}
	return biomas;
}

/**
 * El primer bioma que acepta el clima en ese lugar (el último acepta todo). Sin el lugar, no se elige ninguno con
 * `cercaDe`: no se sabe qué hay cerca. Lanza `No hay biomas cargados` si no hay ninguno.
 */
export function biomaDelClima(clima: Clima, lugar?: Lugar): DatosBioma {
	return elegir(clima, lugar, () => 0);
}

/**
 * El primer bioma que acepta el clima y el lugar. `holgura` son los tiles que se suman a la distancia de `cercaDe`: se
 * calcula solo si hace falta.
 */
function elegir(clima: Clima, lugar: Lugar | undefined, holgura: () => number): DatosBioma {
	const biomas = RegistroDeBiomas.todos();
	if (biomas.length === 0) {
		throw new Error('No hay biomas cargados');
	}
	// Los datos garantizan que el último acepta todo; por las dudas, ese.
	return biomas.find((bioma) => aceptaElLugar(bioma, clima, lugar, holgura)) ?? biomas[biomas.length - 1];
}

function aceptaElLugar(bioma: DatosBioma, clima: Clima, lugar: Lugar | undefined, holgura: () => number): boolean {
	if (!aceptaElClima(bioma, clima)) return false;
	if (!bioma.cercaDe) return true;
	if (!lugar) return false;
	return hayCerca(bioma.cercaDe.bioma, lugar, bioma.cercaDe.distancia + holgura());
}

/**
 * Si algún punto de la rejilla del clima a `distancia` tiles o menos del lugar es de la zona del bioma. Con la rejilla
 * (cada `PASO_DE_LA_REJILLA` tiles) el borde del otro bioma se conoce con un error de unos pocos tiles.
 */
function hayCerca(id: string, { x, y }: Lugar, distancia: number): boolean {
	const desdeX = Math.ceil((x - distancia) / PASO_DE_LA_REJILLA);
	const hastaX = Math.floor((x + distancia) / PASO_DE_LA_REJILLA);
	const desdeY = Math.ceil((y - distancia) / PASO_DE_LA_REJILLA);
	const hastaY = Math.floor((y + distancia) / PASO_DE_LA_REJILLA);
	for (let gx = desdeX; gx <= hastaX; gx++) {
		for (let gy = desdeY; gy <= hastaY; gy++) {
			const cerca = Math.hypot((gx * PASO_DE_LA_REJILLA) - x, (gy * PASO_DE_LA_REJILLA) - y) <= distancia;
			if (cerca && esDelBiomaEnLaRejilla(id, gx, gy)) return true;
		}
	}
	return false;
}

/** Cuántos puntos se guardan como mucho en `zonasDeLaRejilla` antes de vaciarla. */
const MAXIMO_EN_CACHE = 200000;
/** Si cada punto de la rejilla es de la zona de un bioma, por `id|gx,gy`, de la semilla y la versión de los biomas. */
const zonasDeLaRejilla: { semilla: string | null; version: number; puntos: Map<string, boolean> } = { semilla: null, version: -1, puntos: new Map() };

/**
 * Si la zona del punto (gx, gy) de la rejilla es del bioma. Solo hace falta revisar los biomas hasta él: como el bioma de
 * `cercaDe` está antes y no tiene `cercaDe` (lo validan los datos), esto no vuelve a preguntar por el mismo bioma.
 */
function esDelBiomaEnLaRejilla(id: string, gx: number, gy: number): boolean {
	const semilla = String(RNG.obtenerSemilla());
	if (zonasDeLaRejilla.semilla !== semilla || zonasDeLaRejilla.version !== RegistroDeBiomas.version || zonasDeLaRejilla.puntos.size >= MAXIMO_EN_CACHE) {
		zonasDeLaRejilla.semilla = semilla;
		zonasDeLaRejilla.version = RegistroDeBiomas.version;
		zonasDeLaRejilla.puntos.clear();
	}
	const clave = `${ id }|${ gx },${ gy }`;
	let resultado = zonasDeLaRejilla.puntos.get(clave);
	if (resultado === undefined) {
		const lugar = { x: gx * PASO_DE_LA_REJILLA, y: gy * PASO_DE_LA_REJILLA };
		const clima = climaEn(lugar.x, lugar.y);
		resultado = false;
		for (const bioma of RegistroDeBiomas.todos()) {
			if (aceptaElLugar(bioma, clima, lugar, () => 0)) {
				resultado = bioma.id === id;
				break;
			}
			if (bioma.id === id) break;
		}
		zonasDeLaRejilla.puntos.set(clave, resultado);
	}
	return resultado;
}

/** El bioma de la zona del tile: el de su clima y su lugar, sin mezclar; bajo tierra, `biomaDelSubsuelo`. Es el que ve el jugador. */
export function biomaDeLaZona(posicion: PosicionLocal): DatosBioma {
	if (posicion.cz > 0) return biomaDelSubsuelo(posicion);
	const { x, y } = obtenerGlobal(posicion);
	return biomaDelClima(climaEn(x, y), { x, y });
}

/** El bioma del chunk: el de la zona de su centro. */
export function biomaDelChunk({ cx, cy, cz }: ChunkPos): DatosBioma {
	const centro = Math.floor(TAMAÑO_CHUNK / 2);
	return biomaDeLaZona({ cx, cy, cz, tx: centro, ty: centro });
}

/**
 * El bioma que elige el terreno del tile: el de su clima movido hasta `MEZCLA` por campo, y con la distancia de `cercaDe`
 * movida hasta `DISTANCIA_SUAVE + DISTANCIA_POR_TILE` tiles. Bajo tierra es el de la zona: no se mezclan.
 */
export function biomaDelTile(posicion: PosicionLocal): DatosBioma {
	if (posicion.cz > 0) return biomaDelSubsuelo(posicion);
	const { x, y } = obtenerGlobal(posicion);
	return biomaDelTileEn(x, y);
}

/** `biomaDelTile` con la posición global (x, y) de la superficie. */
export function biomaDelTileEn(x: number, y: number): DatosBioma {
	const clima = climaEn(x, y);
	const lugar = { x, y };
	const holgura = (): number => holguraDeLaDistancia(x, y);
	// Lejos de todos los umbrales, la mezcla no cambia nada: se ahorra su ruido (casi todos los tiles).
	if (!cercaDeUnUmbral(clima)) return elegir(clima, lugar, holgura);
	CAMPOS_DEL_CLIMA.forEach((campo) => {
		const suave = (RNG.getRuidoSuave(CANALES_DE_MEZCLA_SUAVE[campo], x * FRECUENCIA_DE_LA_MEZCLA, y * FRECUENCIA_DE_LA_MEZCLA) * 2) - 1;
		const porTile = (RNG.getAleatorioDePosicion(x, y, 0, CANALES_DE_MEZCLA_POR_TILE[campo]) * 2) - 1;
		clima[campo] += (suave * MEZCLA_SUAVE) + (porTile * MEZCLA_POR_TILE);
	});
	return elegir(clima, lugar, holgura);
}

/** Cuántos tiles se suman (o se restan) a la distancia de `cercaDe` en el tile (x, y). */
function holguraDeLaDistancia(x: number, y: number): number {
	const suave = (RNG.getRuidoSuave(CANAL_DE_DISTANCIA_SUAVE, x * FRECUENCIA_DE_LA_MEZCLA, y * FRECUENCIA_DE_LA_MEZCLA) * 2) - 1;
	const porTile = (RNG.getAleatorioDePosicion(x, y, 0, CANAL_DE_DISTANCIA_POR_TILE) * 2) - 1;
	return (suave * DISTANCIA_SUAVE) + (porTile * DISTANCIA_POR_TILE);
}

/** Los umbrales de cada campo del clima en los datos (los `min` y `max` de los biomas), cacheados por la versión del registro. */
let umbrales: { version: number; porCampo: Record<CampoDelClima, number[]> } | null = null;

/** Si algún campo del clima está a `MEZCLA` o menos de un umbral: solo ahí la mezcla puede cambiar el bioma. */
function cercaDeUnUmbral(clima: Clima): boolean {
	if (umbrales?.version !== RegistroDeBiomas.version) {
		const porCampo = { altitud: [], temperatura: [], humedad: [] } as Record<CampoDelClima, number[]>;
		RegistroDeBiomas.todos().forEach((bioma) => CAMPOS_DEL_CLIMA.forEach((campo) => {
			const rango = bioma.clima?.[campo];
			if (rango?.min !== undefined) porCampo[campo].push(rango.min);
			if (rango?.max !== undefined) porCampo[campo].push(rango.max);
		}));
		umbrales = { version: RegistroDeBiomas.version, porCampo };
	}
	const { porCampo } = umbrales;
	return CAMPOS_DEL_CLIMA.some((campo) => porCampo[campo].some((umbral) => Math.abs(clima[campo] - umbral) <= MEZCLA));
}
