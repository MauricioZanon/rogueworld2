import { DatosBioma, ESTACIONES } from '../../datos/esquemas/biomas';
import RNG from '../../utils/RNG/RNG';
import { diaDeJuego, DIAS_POR_ESTACION, horaDelDia, horasTranscurridas, momentoDelAño, MS_POR_DIA_DE_JUEGO } from '../../utils/tiempo/calendario';
import { Tiempo } from '../../utils/tiempo/Tiempo';
import { biomaDelClima, biomaDelSubsuelo } from '../biomas/biomas';
import { climaEn, percentil } from '../biomas/clima';
import { RegistroDeBiomas } from '../biomas/RegistroDeBiomas';
import { tileCargado } from '../chunksCargados';
import { bajoTecho } from '../habitaciones';
import { obtenerGlobal, PosicionLocal } from '../Posicion';

/**
 * El tiempo que hace y la temperatura del aire en cada lugar (spec `specs/archivo/31-clima-y-temperatura.md`, puntos 3 y 5). El cielo
 * es uno solo para toda la superficie y sale de la semilla y del reloj; la temperatura sale además del bioma de la zona, y
 * con ella si lo que cae es lluvia o nieve. Bajo tierra no hay tiempo y la temperatura es fija. Nada de esto consume el
 * `RNG` ni se guarda.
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
	/** Moja a quien está al aire libre (el efecto `wet`). */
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

/** Cuánto avanza el cielo por hora de juego, en unidades del ruido: el tiempo cambia cada 4 o 5 horas en promedio. */
const VELOCIDAD_DEL_TIEMPO = 0.04;
/** La fila del ruido que recorre el reloj: cualquiera que no pase por los vértices del ruido, que valen siempre lo mismo. */
const FILA_DEL_RUIDO = 0.37;
/** La fracción del tiempo en que llueve o nieva. */
export const PRECIPITACION = 0.25;
/** La fracción del tiempo en que hay niebla, antes de los factores de la hora y si no precipita. */
const NIEBLA = 0.12;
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
/** Si lo que cae es nieve se calcula una vez por celda de este lado (en tiles) y por minuto de juego. */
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

/** El cielo de toda la superficie: lo que hace, sin decir si lo que cae es lluvia o nieve (depende del frío de cada lugar). */
type Cielo = 'despejado' | 'nublado' | 'niebla' | 'precipitacion' | 'precipitacionFuerte';

/** La caché del cielo y de las celdas en que nieva, del minuto, la semilla y la versión de los biomas con que se calculó. */
const cache: { clave: string | null, cielo: Cielo, nieva: Map<string, boolean> } = { clave: null, cielo: 'despejado', nieva: new Map() };

/**
 * El tiempo que le llega al tile (TCH-4 de `specs/archivo/56-refugio-y-base.md`): el del cielo (`tiempoDelCieloEn`) o, bajo un techo y bajo tierra,
 * `null`. Es lo que moja, apaga el fuego, acorta la vista, frena y enfría.
 */
export function tiempoEn(posicion: PosicionLocal, transcurrido = Tiempo.obtenerTranscurrido()): IdTiempo | null {
	return bajoTecho(posicion) ? null : tiempoDelCieloEn(posicion, transcurrido);
}

/**
 * El tiempo que hace en el lugar (TIEM-2), aunque haya un techo, o `null` bajo tierra. El cielo es el mismo en toda la superficie: caminar no
 * cambia el tiempo, salvo que llueva y se llegue a un lugar bajo cero, donde nieva, o que nieve y se llegue a una cumbre (`expuesto`), donde hay ventisca. Depende solo de la semilla, de la
 * posición y del reloj: no consume el `RNG`. El de los tests (`usarTiempo`) y el forzado por el debug lo reemplazan.
 */
export function tiempoDelCieloEn(posicion: PosicionLocal, transcurrido = Tiempo.obtenerTranscurrido()): IdTiempo | null {
	if (deLaPrueba) return deLaPrueba(posicion, transcurrido);
	if (posicion.cz > 0) return null;
	if (forzado) return forzado;
	const minuto = Math.floor(transcurrido / MS_POR_MINUTO);
	const clave = `${ String(RNG.obtenerSemilla()) }|${ minuto }|${ RegistroDeBiomas.version }`;
	if (cache.clave !== clave) {
		cache.clave = clave;
		cache.cielo = calcularCielo(minuto * MS_POR_MINUTO);
		cache.nieva.clear();
	}
	if (cache.cielo === 'precipitacion') {
		if (!nievaEn(posicion, minuto)) return 'lluvia';
		return aMercedDelViento(posicion) ? 'ventisca' : 'nieve';
	}
	if (cache.cielo === 'precipitacionFuerte') return nievaEn(posicion, minuto) ? 'ventisca' : 'tormenta';
	return cache.cielo;
}

/**
 * Si el terreno está a merced del viento (`expuesto`: la cumbre de los guivernos, LPD-2 de `specs/archivo/62-locaciones-por-nivel.md`): ahí toda nevada es una ventisca. Sin cargar
 * el chunk: si no está cargado, no.
 */
function aMercedDelViento(posicion: PosicionLocal): boolean {
	return !!tileCargado(posicion)?.terreno?.expuesto;
}

/** Si lo que cae en el tile en ese minuto es nieve: la temperatura de su bioma es `TEMPERATURA_DE_NIEVE` o menos. */
function nievaEn(posicion: PosicionLocal, minuto: number): boolean {
	const global = obtenerGlobal(posicion);
	const cx = Math.floor(global.x / CELDA);
	const cy = Math.floor(global.y / CELDA);
	const claveDeCelda = `${ cx },${ cy }`;
	let nieva = cache.nieva.get(claveDeCelda);
	if (nieva === undefined) {
		const x = (cx * CELDA) + Math.floor(CELDA / 2);
		const y = (cy * CELDA) + Math.floor(CELDA / 2);
		nieva = temperaturaDelBioma(biomaDelClima(climaEn(x, y), { x, y }), minuto * MS_POR_MINUTO) <= TEMPERATURA_DE_NIEVE;
		cache.nieva.set(claveDeCelda, nieva);
	}
	return nieva;
}

/** El tipo del tiempo que le llega al tile, o `null` bajo un techo y bajo tierra. */
export function tipoDeTiempoEn(posicion: PosicionLocal, transcurrido?: number): Readonly<TipoDeTiempo> | null {
	const id = tiempoEn(posicion, transcurrido);
	return id ? TIPOS_DE_TIEMPO[id] : null;
}

/** El tipo del tiempo que hace en el lugar, aunque haya un techo (la luz del día, lo que muestra el sidebar), o `null` bajo tierra. */
export function tipoDelCieloEn(posicion: PosicionLocal, transcurrido?: number): Readonly<TipoDeTiempo> | null {
	const id = tiempoDelCieloEn(posicion, transcurrido);
	return id ? TIPOS_DE_TIEMPO[id] : null;
}

/** El cielo en ese momento: dos campos de ruido suave que recorre el reloj, uno para la precipitación y otro para la niebla. */
function calcularCielo(transcurrido: number): Cielo {
	const horas = horasTranscurridas(transcurrido);
	const alEmpezar = horas < HORAS_DE_BUEN_TIEMPO_AL_EMPEZAR;
	const campo = (canal: number): number => (
		percentil(RNG.getRuidoSuave(canal, horas * VELOCIDAD_DEL_TIEMPO, FILA_DEL_RUIDO), DESVIO_DEL_RUIDO_SUAVE)
	);
	const lluvia = campo(CANAL_DE_PRECIPITACION);
	if (!alEmpezar && lluvia >= 1 - PRECIPITACION) {
		return lluvia >= 1 - (PRECIPITACION * FRACCION_FUERTE) ? 'precipitacionFuerte' : 'precipitacion';
	}
	const hora = horaDelDia(transcurrido);
	const deMadrugada = hora >= 3 && hora < 9;
	const chanceDeNiebla = NIEBLA * (deMadrugada ? NIEBLA_DE_MADRUGADA : NIEBLA_DE_DIA);
	if (!alEmpezar && campo(CANAL_DE_NIEBLA) >= 1 - chanceDeNiebla) return 'niebla';
	// En las primeras horas, lo que sería lluvia queda en nubes.
	return lluvia >= 1 - PRECIPITACION - NUBLADO ? 'nublado' : 'despejado';
}

/**
 * La temperatura del aire en el tile sin lo que enfría el tiempo que hace (TEMP-1): la del bioma de la zona en ese momento
 * del año y del día; bajo tierra, la de siempre (`temperaturaDelSubsuelo`).
 */
export function temperaturaSinElTiempo(posicion: PosicionLocal, transcurrido = Tiempo.obtenerTranscurrido()): number {
	if (posicion.cz > 0) return temperaturaDelSubsuelo(posicion);
	const { x, y } = obtenerGlobal(posicion);
	return temperaturaDelBioma(biomaDelClima(climaEn(x, y), { x, y }), transcurrido);
}

/**
 * La temperatura de un lugar del subsuelo (SUB-4 de `specs/archivo/63-subsuelo-profundo.md`): la de su bioma o, si no dice,
 * `TEMPERATURA_BAJO_TIERRA`. Es la misma todo el año y a toda hora.
 */
export function temperaturaDelSubsuelo(posicion: PosicionLocal): number {
	const temperatura = biomaDelSubsuelo(posicion).tiempo?.temperatura;
	return typeof temperatura === 'number' ? temperatura : TEMPERATURA_BAJO_TIERRA;
}

/** La temperatura del aire en el tile (TEMP-1): sin el tiempo, menos lo que enfría el tiempo que hace. */
export function temperaturaDelAire(posicion: PosicionLocal, transcurrido = Tiempo.obtenerTranscurrido()): number {
	const tipo = tipoDeTiempoEn(posicion, transcurrido);
	return temperaturaSinElTiempo(posicion, transcurrido) - (tipo?.enfria ?? 0);
}

/** La caché de las medias del día por celda, del día, la semilla y la versión de los biomas con que se calculó. */
const cacheDeMedias: { clave: string | null, medias: Map<string, number> } = { clave: null, medias: new Map() };

/**
 * La temperatura media del día en el tile (RNI-2 de `specs/archivo/53-renovacion-del-mundo.md`): la del bioma de su celda (de `CELDA`
 * tiles, como la nieve que cae) a mediodía, sin la variación del día ni el tiempo que hace, así que cambia una vez por día. Bajo
 * tierra, la de siempre. Sin el `RNG`.
 */
export function temperaturaMediaDelDia(posicion: PosicionLocal, transcurrido = Tiempo.obtenerTranscurrido()): number {
	if (posicion.cz > 0) return temperaturaDelSubsuelo(posicion);
	const dia = diaDeJuego(transcurrido);
	const clave = `${ String(RNG.obtenerSemilla()) }|${ dia }|${ RegistroDeBiomas.version }`;
	if (cacheDeMedias.clave !== clave) {
		cacheDeMedias.clave = clave;
		cacheDeMedias.medias.clear();
	}
	const global = obtenerGlobal(posicion);
	const cx = Math.floor(global.x / CELDA);
	const cy = Math.floor(global.y / CELDA);
	const claveDeCelda = `${ cx },${ cy }`;
	let media = cacheDeMedias.medias.get(claveDeCelda);
	if (media === undefined) {
		const x = (cx * CELDA) + Math.floor(CELDA / 2);
		const y = (cy * CELDA) + Math.floor(CELDA / 2);
		// El mediodía del día: `diaDeJuego` cambia a medianoche, doce horas antes.
		media = temperaturaDelAño(biomaDelClima(climaEn(x, y), { x, y }), dia * MS_POR_DIA_DE_JUEGO);
		cacheDeMedias.medias.set(claveDeCelda, media);
	}
	return media;
}

/**
 * La temperatura del bioma en ese momento: la de cada estación vale en su mitad (el día 15, a mediodía), y en el medio se
 * interpola linealmente (también del invierno a la primavera); más la variación del día.
 */
export function temperaturaDelBioma(bioma: DatosBioma, transcurrido: number): number {
	const delDia = AMPLITUD_DIARIA * Math.cos((2 * Math.PI * (horaDelDia(transcurrido) - HORA_MAS_CALIDA)) / 24);
	return temperaturaDelAño(bioma, transcurrido) + delDia;
}

/** La temperatura del bioma en ese momento del año, sin la variación del día (ver `temperaturaDelBioma`). */
function temperaturaDelAño(bioma: DatosBioma, transcurrido: number): number {
	const tramo = (momentoDelAño(transcurrido) - (DIAS_POR_ESTACION / 2)) / DIAS_POR_ESTACION;
	const desde = Math.floor(tramo);
	const fraccion = tramo - desde;
	const estaciones = ESTACIONES.length;
	const temperaturas = bioma.tiempo.temperatura;
	// Los de la superficie dicen la de cada estación: lo validan los datos.
	if (typeof temperaturas === 'number') return temperaturas;
	const anterior = temperaturas[ESTACIONES[((desde % estaciones) + estaciones) % estaciones]];
	const siguiente = temperaturas[ESTACIONES[(((desde + 1) % estaciones) + estaciones) % estaciones]];
	return (anterior * (1 - fraccion)) + (siguiente * fraccion);
}
