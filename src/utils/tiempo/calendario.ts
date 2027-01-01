import { ESTACIONES, Estacion } from '../../datos/esquemas/biomas';
import { Tiempo } from './Tiempo';

/**
 * El calendario del juego (spec `specs/archivo/31-clima-y-temperatura.md`, punto 1): cuatro estaciones de `DIAS_POR_ESTACION` días, empezando
 * por la primavera. La partida empieza a mediodía del día `DIA_INICIAL + 1` de la primavera del año 1. Todo se deduce del
 * reloj (`Tiempo.obtenerTranscurrido`): no hay nada que guardar.
 */

export { ESTACIONES };
export type { Estacion };

export const DIAS_POR_ESTACION = 30;
export const DIAS_POR_AÑO = DIAS_POR_ESTACION * ESTACIONES.length;
/** El día del año en que empieza la partida, contando desde 0: el 15 de la primavera. */
export const DIA_INICIAL = 14;

/** El nombre de cada estación para el jugador. */
export const NOMBRES_DE_ESTACIONES: Record<Estacion, string> = {
	primavera: 'spring',
	verano: 'summer',
	otono: 'autumn',
	invierno: 'winter',
};

const MS_POR_HORA = 3_600_000;
const MS_POR_DIA = 24 * MS_POR_HORA;
/** A qué hora empieza el amanecer (`Dawn`) y el atardecer (`Dusk`): los tramos de la luz natural de `Tiempo`. */
export const HORA_DEL_AMANECER = 5;
export const HORA_DEL_ANOCHECER = 18;
/** A qué hora termina el amanecer y a qué hora termina el atardecer: empieza la noche. */
export const FIN_DEL_AMANECER = 8;
export const HORA_DE_LA_NOCHE = 21;
/** La partida empieza a mediodía: las horas que ya pasaron del primer día. */
const HORA_INICIAL = 12;
export const MS_POR_DIA_DE_JUEGO = MS_POR_DIA;
const MS_POR_ESTACION = DIAS_POR_ESTACION * MS_POR_DIA;
const MS_POR_AÑO = DIAS_POR_AÑO * MS_POR_DIA;
/** Los ms desde la medianoche del primer día del año 1 hasta el principio de la partida. */
const MS_ANTES_DEL_PRINCIPIO = (DIA_INICIAL * MS_POR_DIA) + (HORA_INICIAL * MS_POR_HORA);

export type FechaDelJuego = {
	/** Desde 1. */
	año: number,
	estacion: Estacion,
	/** El día de la estación, desde 1. */
	dia: number,
};

/** Los días (con decimales) desde la medianoche del primer día del año 1. */
function diasDesdeElPrincipio(transcurrido: number): number {
	return DIA_INICIAL + ((transcurrido + (HORA_INICIAL * MS_POR_HORA)) / MS_POR_DIA);
}

/** La fecha del juego: el año, la estación y el día (que cambia a medianoche). */
export function fechaDelJuego(transcurrido = Tiempo.obtenerTranscurrido()): FechaDelJuego {
	const dias = Math.floor(diasDesdeElPrincipio(transcurrido));
	const delAño = ((dias % DIAS_POR_AÑO) + DIAS_POR_AÑO) % DIAS_POR_AÑO;
	return {
		año: Math.floor(dias / DIAS_POR_AÑO) + 1,
		estacion: ESTACIONES[Math.floor(delAño / DIAS_POR_ESTACION)],
		dia: (delAño % DIAS_POR_ESTACION) + 1,
	};
}

/** Los días desde el principio del año, con decimales (de 0 a `DIAS_POR_AÑO`): para interpolar la temperatura. */
export function momentoDelAño(transcurrido = Tiempo.obtenerTranscurrido()): number {
	const dias = diasDesdeElPrincipio(transcurrido);
	return ((dias % DIAS_POR_AÑO) + DIAS_POR_AÑO) % DIAS_POR_AÑO;
}

/** El número del día de juego, que cambia a medianoche: para lo que pasa una vez por día. */
export function numeroDeDia(transcurrido = Tiempo.obtenerTranscurrido()): number {
	return Math.floor(diasDesdeElPrincipio(transcurrido));
}

/** A qué hora cobran y comen los seguidores (SEL-1 y SEL-2 de `specs/archivo/66-seguidores.md`): una después de levantarse los aldeanos. */
export const HORA_DE_COBRAR = 8;

/** Cuántas veces fueron las `HORA_DE_COBRAR`: el número del día de cobro. */
export function diaDeCobro(transcurrido = Tiempo.obtenerTranscurrido()): number {
	return Math.floor(diasDesdeElPrincipio(transcurrido) - (HORA_DE_COBRAR / 24));
}

/** La hora del día, con decimales (de 0 a 24). */
export function horaDelDia(transcurrido = Tiempo.obtenerTranscurrido()): number {
	const dias = diasDesdeElPrincipio(transcurrido);
	return (dias - Math.floor(dias)) * 24;
}

/**
 * Los milisegundos de juego que faltan para la próxima vez que sean las `hora` en punto (PLW-1 de
 * `specs/archivo/52-partidas-largas.md`): si ya son, un día entero.
 */
export function msHastaLaHora(hora: number, transcurrido = Tiempo.obtenerTranscurrido()): number {
	const faltan = Math.round((((hora - horaDelDia(transcurrido)) % 24) + 24) % 24 * MS_POR_HORA);
	return faltan > 0 ? faltan : MS_POR_DIA;
}

/** La estación en ese momento. */
export function estacionEn(transcurrido = Tiempo.obtenerTranscurrido()): Estacion {
	return ESTACIONES[indiceDeLaEstacion(transcurrido)];
}

function indiceDeLaEstacion(transcurrido: number): number {
	return Math.floor(msDelAño(transcurrido) / MS_POR_ESTACION);
}

/** Los ms desde el principio del año, en enteros si `transcurrido` lo es (sin los decimales de `momentoDelAño`). */
function msDelAño(transcurrido: number): number {
	return (((transcurrido + MS_ANTES_DEL_PRINCIPIO) % MS_POR_AÑO) + MS_POR_AÑO) % MS_POR_AÑO;
}

/**
 * Los ms de juego entre las dos fechas que caen en esas estaciones (RNR-3 de `specs/archivo/53-renovacion-del-mundo.md`): lo que crece
 * una planta que solo crece en ellas. Con `hasta` antes que `desde`, 0.
 */
export function msEnEstaciones(desde: number, hasta: number, estaciones: readonly Estacion[] = ESTACIONES): number {
	let total = 0;
	let momento = desde;
	while (momento < hasta) {
		const indice = indiceDeLaEstacion(momento);
		const fin = Math.min(hasta, momento + ((indice + 1) * MS_POR_ESTACION) - msDelAño(momento));
		if (estaciones.includes(ESTACIONES[indice])) total += fin - momento;
		momento = fin;
	}
	return total;
}

/** Los ms de juego que faltan para que termine la estación de ese momento. */
export function msHastaElFinDeLaEstacion(transcurrido = Tiempo.obtenerTranscurrido()): number {
	return ((indiceDeLaEstacion(transcurrido) + 1) * MS_POR_ESTACION) - msDelAño(transcurrido);
}

/**
 * La primera de esas estaciones que empieza después del momento (la de ahora no cuenta, aunque esté entre ellas): hasta cuándo no
 * crece una planta fuera de estación. `null` sin estaciones.
 */
export function proximaEstacion(estaciones: readonly Estacion[], transcurrido = Tiempo.obtenerTranscurrido()): Estacion | null {
	const actual = indiceDeLaEstacion(transcurrido);
	for (let paso = 1; paso <= ESTACIONES.length; paso++) {
		const estacion = ESTACIONES[(actual + paso) % ESTACIONES.length];
		if (estaciones.includes(estacion)) return estacion;
	}
	return null;
}

/** El día de juego (desde 0, el primero de la partida, que cambia a medianoche): para lo que se calcula una vez por día. */
export function diaDeJuego(transcurrido = Tiempo.obtenerTranscurrido()): number {
	return Math.floor((transcurrido + (HORA_INICIAL * MS_POR_HORA)) / MS_POR_DIA);
}

/** El momento en que termina el día de juego (la medianoche siguiente): para lo que se cuenta día por día. */
export function finDelDiaDeJuego(transcurrido = Tiempo.obtenerTranscurrido()): number {
	return ((diaDeJuego(transcurrido) + 1) * MS_POR_DIA) - (HORA_INICIAL * MS_POR_HORA);
}

/** Las horas de juego desde el principio, con decimales: para mover los frentes del tiempo. */
export function horasTranscurridas(transcurrido = Tiempo.obtenerTranscurrido()): number {
	return transcurrido / MS_POR_HORA;
}

/** `Spring, day 15`, y desde el segundo año, `Winter, day 3, year 2`. */
export function textoDeLaFecha({ año, estacion, dia }: FechaDelJuego): string {
	const nombre = NOMBRES_DE_ESTACIONES[estacion];
	const texto = `${ nombre.charAt(0).toUpperCase() }${ nombre.slice(1) }, day ${ dia }`;
	return año > 1 ? `${ texto }, year ${ año }` : texto;
}

/**
 * El momento del día como lo ve el jugador, sin la hora exacta: el amanecer y el atardecer coinciden con los tramos de la
 * luz natural (`Tiempo`, de 5 a 8 y de 18 a 21).
 */
export function momentoDelDia(hora = horaDelDia()): string {
	if (hora < HORA_DEL_AMANECER) return 'Night';
	if (hora < FIN_DEL_AMANECER) return 'Dawn';
	if (hora < 12) return 'Morning';
	if (hora < HORA_DEL_ANOCHECER) return 'Afternoon';
	if (hora < HORA_DE_LA_NOCHE) return 'Dusk';
	return 'Night';
}

/** Si es de noche: entre el atardecer y el amanecer. */
export function esDeNoche(hora = horaDelDia()): boolean {
	return hora < HORA_DEL_AMANECER || hora >= HORA_DE_LA_NOCHE;
}

/** Si amanece o anochece. */
export function esElCrepusculo(hora = horaDelDia()): boolean {
	return (hora >= HORA_DEL_AMANECER && hora < FIN_DEL_AMANECER) || (hora >= HORA_DEL_ANOCHECER && hora < HORA_DE_LA_NOCHE);
}
