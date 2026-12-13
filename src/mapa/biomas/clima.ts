import { CampoDelClima } from '../../datos/esquemas/biomas';
import RNG from '../../utils/RNG/RNG';
import { TAMAÑO_CHUNK } from '../Chunk';

/**
 * El clima de cada lugar de la superficie (spec `specs/archivo/biomas.md`, BIOC-2): tres campos de ruido suave a gran escala, cada uno
 * llevado a percentiles (de 0 a 1, repartidos de forma pareja), así que un umbral de los datos se lee como una fracción
 * del mundo. Depende solo de la semilla y de la posición: no consume el `RNG`.
 */

export type Clima = Record<CampoDelClima, number>;

/** La frecuencia de los campos del clima: una región mide del orden de 10 chunks. */
export const FRECUENCIA_DEL_CLIMA = 0.004;
/** El canal de `RNG.getRuidoSuave` de cada campo. */
const CANALES_DEL_CLIMA: Record<CampoDelClima, number> = { altitud: 1, temperatura: 2, humedad: 3 };
/** El desvío estándar del ruido suave (medido sobre muchas semillas): con él se pasa a percentiles. */
const DESVIO_DEL_RUIDO_SUAVE = 0.1454;

/** El clima cerca del inicio: una pradera templada, lejos de todos los umbrales. */
export const CLIMA_DEL_INICIO: Readonly<Clima> = Object.freeze({ altitud: 0.5, temperatura: 0.5, humedad: 0.25 });
/** El centro del inicio: donde empieza el jugador, en el chunk 0,0. */
const CENTRO_DEL_INICIO = { x: 12, y: 12 };
/** Hasta qué distancia (en tiles) del centro del inicio el clima es del todo el del inicio. */
export const RADIO_TEMPLADO = 2 * TAMAÑO_CHUNK;
/** Desde qué distancia (en tiles) del centro del inicio el clima es del todo el del ruido. */
export const RADIO_SIN_INICIO = 6 * TAMAÑO_CHUNK;

/** El clima de la posición global (x, y) de la superficie, con el inicio templado. */
export function climaEn(x: number, y: number): Clima {
	const peso = pesoDelInicio(x, y);
	if (peso === 1) return { ...CLIMA_DEL_INICIO };
	const natural = climaDelRuido(x, y);
	if (peso === 0) return natural;
	return {
		altitud: mezclar(natural.altitud, CLIMA_DEL_INICIO.altitud, peso),
		temperatura: mezclar(natural.temperatura, CLIMA_DEL_INICIO.temperatura, peso),
		humedad: mezclar(natural.humedad, CLIMA_DEL_INICIO.humedad, peso),
	};
}

/**
 * Cada cuántos tiles se calcula el clima del ruido; en el medio se interpola. El clima cambia a escala de cientos de
 * tiles, así que la diferencia no se nota, y generar un chunk calcula 36 puntos en vez de 625.
 */
const PASO_DE_LA_REJILLA = 5;
/** Cuántos puntos de la rejilla se guardan como mucho antes de vaciar la caché. */
const MAXIMO_EN_CACHE = 50000;
/** Los puntos de la rejilla ya calculados, de la semilla con que se calcularon. */
const cache: { semilla: string | null; puntos: Map<string, Clima> } = { semilla: null, puntos: new Map() };

/**
 * El clima del ruido, sin el inicio templado: la interpolación de los puntos de la rejilla que rodean a (x, y). Depende
 * solo de la semilla y de la posición.
 */
export function climaDelRuido(x: number, y: number): Clima {
	const gx = Math.floor(x / PASO_DE_LA_REJILLA);
	const gy = Math.floor(y / PASO_DE_LA_REJILLA);
	const fx = (x / PASO_DE_LA_REJILLA) - gx;
	const fy = (y / PASO_DE_LA_REJILLA) - gy;
	const a = puntoDeLaRejilla(gx, gy);
	const b = puntoDeLaRejilla(gx + 1, gy);
	const c = puntoDeLaRejilla(gx, gy + 1);
	const d = puntoDeLaRejilla(gx + 1, gy + 1);
	const interpolar = (campo: CampoDelClima): number => (
		(((a[campo] * (1 - fx)) + (b[campo] * fx)) * (1 - fy)) + (((c[campo] * (1 - fx)) + (d[campo] * fx)) * fy)
	);
	return { altitud: interpolar('altitud'), temperatura: interpolar('temperatura'), humedad: interpolar('humedad') };
}

function puntoDeLaRejilla(gx: number, gy: number): Clima {
	const semilla = String(RNG.obtenerSemilla());
	if (cache.semilla !== semilla || cache.puntos.size >= MAXIMO_EN_CACHE) {
		cache.semilla = semilla;
		cache.puntos.clear();
	}
	const clave = `${ gx },${ gy }`;
	let punto = cache.puntos.get(clave);
	if (!punto) {
		const x = gx * PASO_DE_LA_REJILLA * FRECUENCIA_DEL_CLIMA;
		const y = gy * PASO_DE_LA_REJILLA * FRECUENCIA_DEL_CLIMA;
		const campo = (canal: number): number => percentil(RNG.getRuidoSuave(canal, x, y), DESVIO_DEL_RUIDO_SUAVE);
		punto = {
			altitud: campo(CANALES_DEL_CLIMA.altitud),
			temperatura: campo(CANALES_DEL_CLIMA.temperatura),
			humedad: campo(CANALES_DEL_CLIMA.humedad),
		};
		cache.puntos.set(clave, punto);
	}
	return punto;
}

/**
 * Cuánto pesa el clima del inicio en (x, y): 1 a `RADIO_TEMPLADO` tiles o menos del centro del inicio, 0 a
 * `RADIO_SIN_INICIO` o más y, en el medio, una curva suave.
 */
export function pesoDelInicio(x: number, y: number): number {
	const distancia = Math.hypot(x - CENTRO_DEL_INICIO.x, y - CENTRO_DEL_INICIO.y);
	if (distancia <= RADIO_TEMPLADO) return 1;
	if (distancia >= RADIO_SIN_INICIO) return 0;
	const t = (distancia - RADIO_TEMPLADO) / (RADIO_SIN_INICIO - RADIO_TEMPLADO);
	return 1 - (t * t * (3 - (2 * t)));
}

function mezclar(natural: number, delInicio: number, peso: number): number {
	return (natural * (1 - peso)) + (delInicio * peso);
}

/**
 * El percentil de un valor de ruido (entre 0 y 1, centrado en 0,5) con ese desvío estándar: la fracción de los valores
 * que son menores, si se reparten como una normal. Así cualquier ruido queda repartido de forma pareja entre 0 y 1.
 */
export function percentil(valor: number, desvio: number): number {
	return 0.5 * (1 + erf((valor - 0.5) / (desvio * Math.SQRT2)));
}

/** La función de error, con la aproximación de Abramowitz y Stegun (7.1.26): error menor que 1,5 × 10⁻⁷. */
function erf(x: number): number {
	const signo = Math.sign(x);
	const a = Math.abs(x);
	const t = 1 / (1 + (0.3275911 * a));
	const polinomio = ((((((((1.061405429 * t) - 1.453152027) * t) + 1.421413741) * t) - 0.284496736) * t) + 0.254829592) * t;
	return signo * (1 - (polinomio * Math.exp(-a * a)));
}
