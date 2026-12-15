import { DatosBioma, ESTACIONES } from '../../datos/esquemas/biomas';
import RNG from '../../utils/RNG/RNG';
import { DIAS_POR_ESTACION, horaDelDia, horasTranscurridas, momentoDelAño } from '../../utils/tiempo/calendario';
import { Tiempo } from '../../utils/tiempo/Tiempo';
import { biomaDelClima } from '../biomas/biomas';
import { climaEn, percentil } from '../biomas/clima';
import { RegistroDeBiomas } from '../biomas/RegistroDeBiomas';
import { obtenerGlobal, PosicionLocal } from '../Posicion';

/**
 * El tiempo que hace y la temperatura del aire en cada lugar (spec `specs/archivo/clima-y-temperatura.md`, puntos 3 y 5). En la superficie
 * salen de la semilla, del reloj y del bioma de la zona; bajo tierra no hay tiempo y la temperatura es fija. Nada de esto
 * consume el `RNG` ni se guarda.
 */

export const IDS_DE_TIEMPO = ['despejado', 'nublado', 'niebla', 'lluvia', 'tormenta', 'nieve', 'ventisca'] as const;
export type IdTiempo = typeof IDS_DE_TIEMPO[number];

/** Lo que hace cada tipo de tiempo (TIEM-1). */
export type TipoDeTiempo = {
	id: IdTiempo,
	/** Para el jugador, en minúscula: `rain`. */
	nombre: string,
	/** Cuántos tiles deja ver como mucho. */
	alcance: number,
	/** Qué parte de la luz del sol deja pasar (de 0 a 1): multiplica la luz natural (`luzNaturalEn`). */
	luz: number,
	/** Apaga el fuego: no se propaga, se gasta más rápido y no se puede prender. */
	apagaElFuego: boolean,
	/** Moja a quien está al aire libre (el efecto `mojado`). */
	moja: boolean,
	/** Multiplica el costo de moverse. */
	movimiento: number,
	/** Cuántos °C le resta a la temperatura del aire. */
	enfria: number,
};

export const TIPOS_DE_TIEMPO: Readonly<Record<IdTiempo, Readonly<TipoDeTiempo>>> = Object.freeze({
	despejado: { id: 'despejado', nombre: 'clear', alcance: Infinity, luz: 1, apagaElFuego: false, moja: false, movimiento: 1, enfria: 0 },
	nublado: { id: 'nublado', nombre: 'cloudy', alcance: Infinity, luz: 0.85, apagaElFuego: false, moja: false, movimiento: 1, enfria: 1 },
	niebla: { id: 'niebla', nombre: 'fog', alcance: 5, luz: 0.8, apagaElFuego: false, moja: false, movimiento: 1, enfria: 1 },
	lluvia: { id: 'lluvia', nombre: 'rain', alcance: 15, luz: 0.75, apagaElFuego: true, moja: true, movimiento: 1, enfria: 2 },
	tormenta: { id: 'tormenta', nombre: 'storm', alcance: 10, luz: 0.6, apagaElFuego: true, moja: true, movimiento: 1.25, enfria: 4 },
	nieve: { id: 'nieve', nombre: 'snow', alcance: 12, luz: 0.85, apagaElFuego: true, moja: false, movimiento: 1, enfria: 2 },
	ventisca: { id: 'ventisca', nombre: 'blizzard', alcance: 5, luz: 0.7, apagaElFuego: true, moja: false, movimiento: 1.5, enfria: 8 },
});

/** La temperatura del aire bajo tierra, siempre (TEMP-1). */
export const TEMPERATURA_BAJO_TIERRA = 12;
/** Cuánto sube el aire a las 15 y baja a las 3 respecto de la temperatura de la estación (TEMP-1). */
export const AMPLITUD_DIARIA = 5;
/** La hora más cálida del día. */
const HORA_MAS_CALIDA = 15;

/** La frecuencia espacial de los frentes: miden del orden de cien tiles, así que dos lugares cercanos tienen casi siempre el mismo tiempo. */
const FRECUENCIA_DEL_TIEMPO = 0.002;
/** Cuánto se mueven los frentes por hora de juego, en unidades del ruido: un lugar cambia de tiempo cada 4 o 5 horas en promedio. */
const VELOCIDAD_DEL_TIEMPO = 0.04;
/** Los canales de `RNG.getRuidoSuave`: los del clima son 1 a 3, los de la mezcla de los biomas 4 a 6 y el de su distancia, 9. */
const CANAL_DE_PRECIPITACION = 7;
const CANAL_DE_NIEBLA = 8;
/** El desvío del ruido suave (el mismo que mide `clima.ts`). */
const DESVIO_DEL_RUIDO_SUAVE = 0.1454;
/** La parte de lo que precipita que es fuerte (tormenta o ventisca). */
const FRACCION_FUERTE = 0.25;
/** Cuánto por debajo del umbral de la precipitación está nublado. */
export const NUBLADO = 0.15;
/** Con el aire a esta temperatura o menos, precipita nieve. */
const TEMPERATURA_DE_NIEVE = 0;
/** La niebla es más frecuente de madrugada (de 3 a 9): su chance se multiplica por esto; el resto del día, por `NIEBLA_DE_DIA`. */
const NIEBLA_DE_MADRUGADA = 2;
const NIEBLA_DE_DIA = 0.5;
/** El tiempo se calcula una vez por celda de este lado (en tiles) y por minuto de juego: los frentes miden cientos de tiles. */
const CELDA = 5;
const MS_POR_MINUTO = 60_000;
/** Las primeras horas de la partida no llueve ni hay niebla (TIEM-2): el jugador empieza con buen tiempo. */
export const HORAS_DE_BUEN_TIEMPO_AL_EMPEZAR = 6;

/** Lo que reemplaza al tiempo del mundo en los tests: el id de cada lugar y momento. */
export type TiempoDePrueba = (posicion: PosicionLocal, transcurrido: number) => IdTiempo | null;
let deLaPrueba: TiempoDePrueba | null = null;

/**
 * Cambia de dónde sale el tiempo que hace; `null` vuelve al del mundo. Para los tests que necesitan un tiempo fijo (como
 * `usarLuzNatural` para la luz).
 */
export function usarTiempo(tiempo: TiempoDePrueba | IdTiempo | null): void {
	deLaPrueba = typeof tiempo === 'string' ? (posicion) => (posicion.cz > 0 ? null : tiempo) : tiempo;
}

/**
 * El tiempo que fuerza el menú de debug en toda la superficie (DBGM-6 de `specs/archivo/menu-de-debug.md`), o `null`. No se guarda:
 * `reiniciarEstadoDePartida` lo quita. Es aparte de `usarTiempo`, que es de los tests.
 */
let forzado: IdTiempo | null = null;

export function forzarTiempo(id: IdTiempo | null): void {
	forzado = id;
}

export function tiempoForzado(): IdTiempo | null {
	return forzado;
}

/** La caché del tiempo por celda, del minuto, la semilla y la versión de los biomas con que se calculó. */
const cache: { clave: string | null, porCelda: Map<string, IdTiempo> } = { clave: null, porCelda: new Map() };

/**
 * El tiempo que hace en el tile (TIEM-2), o `null` bajo tierra. Depende solo de la semilla, de la posición y del reloj: no
 * consume el `RNG`. El de los tests (`usarTiempo`) y el forzado por el debug lo reemplazan.
 */
export function tiempoEn(posicion: PosicionLocal, transcurrido = Tiempo.obtenerTranscurrido()): IdTiempo | null {
	if (deLaPrueba) return deLaPrueba(posicion, transcurrido);
	if (forzado) return posicion.cz > 0 ? null : forzado;
	if (posicion.cz > 0) return null;
	const { x, y } = obtenerGlobal(posicion);
	const minuto = Math.floor(transcurrido / MS_POR_MINUTO);
	const clave = `${ String(RNG.obtenerSemilla()) }|${ minuto }|${ RegistroDeBiomas.version }`;
	if (cache.clave !== clave) {
		cache.clave = clave;
		cache.porCelda.clear();
	}
	const cx = Math.floor(x / CELDA);
	const cy = Math.floor(y / CELDA);
	const claveDeCelda = `${ cx },${ cy }`;
	let tiempo = cache.porCelda.get(claveDeCelda);
	if (!tiempo) {
		const centro = { x: (cx * CELDA) + Math.floor(CELDA / 2), y: (cy * CELDA) + Math.floor(CELDA / 2) };
		tiempo = calcularTiempo(centro.x, centro.y, minuto * MS_POR_MINUTO);
		cache.porCelda.set(claveDeCelda, tiempo);
	}
	return tiempo;
}

/** El tipo del tiempo que hace en el tile, o `null` bajo tierra. */
export function tipoDeTiempoEn(posicion: PosicionLocal, transcurrido?: number): Readonly<TipoDeTiempo> | null {
	const id = tiempoEn(posicion, transcurrido);
	return id ? TIPOS_DE_TIEMPO[id] : null;
}

function calcularTiempo(x: number, y: number, transcurrido: number): IdTiempo {
	const bioma = biomaDelClima(climaEn(x, y), { x, y });
	const horas = horasTranscurridas(transcurrido);
	const alEmpezar = horas < HORAS_DE_BUEN_TIEMPO_AL_EMPEZAR;
	const precipitacion = alEmpezar ? 0 : bioma.tiempo.precipitacion;
	const niebla = alEmpezar ? 0 : bioma.tiempo.niebla;
	const lluvia = percentil(RNG.getRuidoSuave(
		CANAL_DE_PRECIPITACION, (x * FRECUENCIA_DEL_TIEMPO) + (horas * VELOCIDAD_DEL_TIEMPO), y * FRECUENCIA_DEL_TIEMPO
	), DESVIO_DEL_RUIDO_SUAVE);
	if (precipitacion > 0 && lluvia >= 1 - precipitacion) {
		const fuerte = lluvia >= 1 - (precipitacion * FRACCION_FUERTE);
		const nieva = temperaturaDelBioma(bioma, transcurrido) <= TEMPERATURA_DE_NIEVE;
		if (nieva) return fuerte ? 'ventisca' : 'nieve';
		return fuerte ? 'tormenta' : 'lluvia';
	}
	const hora = horaDelDia(transcurrido);
	const deMadrugada = hora >= 3 && hora < 9;
	const chanceDeNiebla = niebla * (deMadrugada ? NIEBLA_DE_MADRUGADA : NIEBLA_DE_DIA);
	const bruma = percentil(RNG.getRuidoSuave(
		CANAL_DE_NIEBLA, (x * FRECUENCIA_DEL_TIEMPO) + (horas * VELOCIDAD_DEL_TIEMPO), y * FRECUENCIA_DEL_TIEMPO
	), DESVIO_DEL_RUIDO_SUAVE);
	if (chanceDeNiebla > 0 && bruma >= 1 - chanceDeNiebla) return 'niebla';
	if (lluvia >= 1 - precipitacion - NUBLADO) return 'nublado';
	return 'despejado';
}

/**
 * La temperatura del aire en el tile sin lo que enfría el tiempo que hace (TEMP-1): la del bioma de la zona en ese momento
 * del año y del día; bajo tierra, `TEMPERATURA_BAJO_TIERRA`.
 */
export function temperaturaSinElTiempo(posicion: PosicionLocal, transcurrido = Tiempo.obtenerTranscurrido()): number {
	if (posicion.cz > 0) return TEMPERATURA_BAJO_TIERRA;
	const { x, y } = obtenerGlobal(posicion);
	return temperaturaDelBioma(biomaDelClima(climaEn(x, y), { x, y }), transcurrido);
}

/** La temperatura del aire en el tile (TEMP-1): sin el tiempo, menos lo que enfría el tiempo que hace. */
export function temperaturaDelAire(posicion: PosicionLocal, transcurrido = Tiempo.obtenerTranscurrido()): number {
	const tipo = tipoDeTiempoEn(posicion, transcurrido);
	return temperaturaSinElTiempo(posicion, transcurrido) - (tipo?.enfria ?? 0);
}

/**
 * La temperatura del bioma en ese momento: la de cada estación vale en su mitad (el día 15, a mediodía), y en el medio se
 * interpola linealmente (también del invierno a la primavera); más la variación del día.
 */
export function temperaturaDelBioma(bioma: DatosBioma, transcurrido: number): number {
	const tramo = (momentoDelAño(transcurrido) - (DIAS_POR_ESTACION / 2)) / DIAS_POR_ESTACION;
	const desde = Math.floor(tramo);
	const fraccion = tramo - desde;
	const estaciones = ESTACIONES.length;
	const temperaturas = bioma.tiempo.temperatura;
	const anterior = temperaturas[ESTACIONES[((desde % estaciones) + estaciones) % estaciones]];
	const siguiente = temperaturas[ESTACIONES[(((desde + 1) % estaciones) + estaciones) % estaciones]];
	const delAño = (anterior * (1 - fraccion)) + (siguiente * fraccion);
	const delDia = AMPLITUD_DIARIA * Math.cos((2 * Math.PI * (horaDelDia(transcurrido) - HORA_MAS_CALIDA)) / 24);
	return delAño + delDia;
}
