import dayjs, { Dayjs, ManipulateType } from 'dayjs';

/** Fija, para que el juego no dependa del día en que se abre. Mediodía: la partida empieza a plena luz. */
const FECHA_INICIAL = dayjs('2000-01-01T12:00:00');

const MS_POR_DIA = 24 * 3_600_000;
const MINUTOS_POR_DIA = 24 * 60;
/** El minuto del día de `FECHA_INICIAL`. */
const MINUTO_INICIAL = 12 * 60;

/** Los días enteros que pasaron desde el comienzo de la partida (AMT-1 de `specs/archivo/58-amenaza-creciente.md`). */
export function diasSobrevividos(transcurrido = Tiempo.obtenerTranscurrido()): number {
	return Math.floor(transcurrido / MS_POR_DIA);
}

export abstract class Tiempo {

	/**
	 * Los milisegundos de juego desde `FECHA_INICIAL`: el estado del reloj. Es un número y no una fecha porque se lee miles de veces por turno (el
	 * tiempo que hace, la luz, la temperatura), y restar fechas de `dayjs` era la quinta parte de lo que tardaba un turno.
	 */
	private static transcurrido = 0;
	/** Se calcula para la hora inicial: si arrancara con un valor fijo, el primer frame se vería con otra luz. */
	private static luzNatural = calcularLuzNatural(0);

	public static obtenerHora(): string {
		return Tiempo.obtenerFecha().format("HH:mm:ss");
	}

	public static obtenerFecha(): Dayjs {
		return FECHA_INICIAL.add(Tiempo.transcurrido, 'millisecond');
	}

	public static avanzar(valor: number, unidad: ManipulateType ="millisecond"): Dayjs {
		Tiempo.fijarTranscurrido(unidad === 'millisecond' ? Tiempo.transcurrido + valor : Tiempo.obtenerFecha().add(valor, unidad).diff(FECHA_INICIAL));
		return Tiempo.obtenerFecha();
	}

	public static obtenerLuzNatural(): number {
		return Tiempo.luzNatural;
	}

	/** Los milisegundos de juego desde la fecha inicial (lo que se guarda de la partida). */
	public static obtenerTranscurrido(): number {
		return Tiempo.transcurrido;
	}

	/** Pone el reloj en la fecha inicial más esos milisegundos: para cargar una partida. */
	public static fijarTranscurrido(milisegundos: number): void {
		// Enteros, como los de una fecha.
		Tiempo.transcurrido = Math.trunc(milisegundos);
		Tiempo.luzNatural = calcularLuzNatural(Tiempo.transcurrido);
	}

	/** Vuelve a la fecha inicial. Para empezar una partida nueva. */
	public static reiniciar(): void {
		Tiempo.fijarTranscurrido(0);
	}

}

/** Luz entre 0.1 (noche) y 1 (día), con amanecer de 5 a 8 y atardecer de 18 a 21. */
function calcularLuzNatural(transcurrido: number): number {
	const minutos = (((MINUTO_INICIAL + Math.floor(transcurrido / 60_000)) % MINUTOS_POR_DIA) + MINUTOS_POR_DIA) % MINUTOS_POR_DIA;
	if(minutos >= 300 && minutos < 480) {
		return 0.00635199 * Math.pow(1.01059529, minutos);
	}else if(minutos >= 1080 && minutos < 1260) {
		return 2.14833262E+37 * Math.pow(minutos, -12.30691935);
	}else if(minutos >= 1260 || minutos < 300) {
		return 0.1;
	}
	return 1;
}
