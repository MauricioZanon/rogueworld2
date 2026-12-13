import { CAMPOS_DEL_CLIMA, CampoDelClima, DatosBioma } from '../../datos/esquemas/biomas';
import RNG from '../../utils/RNG/RNG';
import { TAMAÑO_CHUNK } from '../Chunk';
import { ChunkPos, obtenerGlobal, PosicionLocal } from '../Posicion';
import { Clima, climaEn } from './clima';
import { RegistroDeBiomas } from './RegistroDeBiomas';

/**
 * El bioma de cada lugar de la superficie (spec `specs/archivo/biomas.md`, BIOC-3 y BIOC-4): el primero de `biomas.json` que acepta su
 * clima. El de la zona es el del clima del lugar; el del tile, que elige el terreno, mueve un poco el clima de cada tile,
 * así que el borde entre dos biomas es irregular (con manchas de uno en el otro) y, pegado a él, los tiles se mezclan. Nada
 * de esto consume el `RNG`.
 */

/**
 * Cuánto mueve el clima un ruido suave de alta frecuencia (`FRECUENCIA_DE_LA_MEZCLA`): el borde serpentea y deja manchas de
 * algunos tiles. Con uno por tile (sal y pimienta), las zonas en que el clima queda cerca de un umbral se veían como ruido.
 */
const MEZCLA_SUAVE = 0.02;
/** Cuánto lo mueve, además, un número propio de cada tile: el borde no es una línea limpia. */
const MEZCLA_POR_TILE = 0.008;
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

/** Si el clima está en todos los rangos del bioma (`min` incluido, `max` excluido). Sin `clima`, acepta todo. */
export function aceptaElClima(bioma: DatosBioma, clima: Clima): boolean {
	return CAMPOS_DEL_CLIMA.every((campo) => {
		const rango = bioma.clima?.[campo];
		if (!rango) return true;
		return (rango.min === undefined || clima[campo] >= rango.min) && (rango.max === undefined || clima[campo] < rango.max);
	});
}

/** El primer bioma que acepta el clima (el último acepta todo). Lanza `No hay biomas cargados` si no hay ninguno. */
export function biomaDelClima(clima: Clima): DatosBioma {
	const biomas = RegistroDeBiomas.todos();
	if (biomas.length === 0) {
		throw new Error('No hay biomas cargados');
	}
	// Los datos garantizan que el último acepta todo; por las dudas, ese.
	return biomas.find((bioma) => aceptaElClima(bioma, clima)) ?? biomas[biomas.length - 1];
}

/** El bioma de la zona del tile: el de su clima, sin mezclar. Es el que ve el jugador. */
export function biomaDeLaZona(posicion: PosicionLocal): DatosBioma {
	const { x, y } = obtenerGlobal(posicion);
	return biomaDelClima(climaEn(x, y));
}

/** El bioma del chunk: el de la zona de su centro. */
export function biomaDelChunk({ cx, cy, cz }: ChunkPos): DatosBioma {
	const centro = Math.floor(TAMAÑO_CHUNK / 2);
	return biomaDeLaZona({ cx, cy, cz, tx: centro, ty: centro });
}

/** El bioma que elige el terreno del tile: el de su clima movido hasta `MEZCLA` por campo. */
export function biomaDelTile(posicion: PosicionLocal): DatosBioma {
	const { x, y } = obtenerGlobal(posicion);
	return biomaDelTileEn(x, y);
}

/** `biomaDelTile` con la posición global (x, y) de la superficie. */
export function biomaDelTileEn(x: number, y: number): DatosBioma {
	const clima = climaEn(x, y);
	// Lejos de todos los umbrales, la mezcla no cambia nada: se ahorra su ruido (casi todos los tiles).
	if (!cercaDeUnUmbral(clima)) return biomaDelClima(clima);
	CAMPOS_DEL_CLIMA.forEach((campo) => {
		const suave = (RNG.getRuidoSuave(CANALES_DE_MEZCLA_SUAVE[campo], x * FRECUENCIA_DE_LA_MEZCLA, y * FRECUENCIA_DE_LA_MEZCLA) * 2) - 1;
		const porTile = (RNG.getAleatorioDePosicion(x, y, 0, CANALES_DE_MEZCLA_POR_TILE[campo]) * 2) - 1;
		clima[campo] += (suave * MEZCLA_SUAVE) + (porTile * MEZCLA_POR_TILE);
	});
	return biomaDelClima(clima);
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
