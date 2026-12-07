import dayjs, { Dayjs, ManipulateType } from 'dayjs';

export abstract class Tiempo {

	private static horaActual = dayjs().set("hour", 6).set("minute", 0).set("second", 0);
	/** Se calcula para la hora inicial: si arrancara con un valor fijo, el primer frame se vería con otra luz. */
	private static luzNatural = calcularLuzNatural(Tiempo.horaActual);

	public static obtenerHora(): string {
		return Tiempo.horaActual.format("HH:mm:ss");
	}

	public static obtenerFecha(): Dayjs {
		return Tiempo.horaActual;
	}

	public static avanzar(valor: number, unidad: ManipulateType ="millisecond"): Dayjs {
		Tiempo.horaActual = Tiempo.horaActual.add(valor, unidad);
		Tiempo.luzNatural = calcularLuzNatural(Tiempo.horaActual);
		return Tiempo.horaActual;
	}

	public static obtenerLuzNatural(): number {
		return Tiempo.luzNatural;
	}

}

/** Luz entre 0.1 (noche) y 1 (día), con amanecer de 5 a 8 y atardecer de 18 a 21. */
function calcularLuzNatural(hora: Dayjs): number {
	const minutos = hora.minute() + (hora.hour() * 60);
	if(minutos >= 300 && minutos < 480) {
		return 0.00635199 * Math.pow(1.01059529, minutos);
	}else if(minutos >= 1080 && minutos < 1260) {
		return 2.14833262E+37 * Math.pow(minutos, -12.30691935);
	}else if(minutos >= 1260 || minutos < 300) {
		return 0.1;
	}
	return 1;
}
