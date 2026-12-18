import { DatosHabitacion } from '../../datos/esquemas/habitaciones';

/**
 * Las formas de las habitaciones del dungeon de `habitaciones.json`, en orden (spec `specs/archivo/47-variantes-de-locaciones.md`, FOR-1). Las
 * carga `Definiciones.recargar`. No depende de nada más que de los tipos de los datos, para que `Definiciones` lo importe sin
 * ciclos.
 */
export class RegistroDeHabitaciones {

	private static formas: DatosHabitacion[] = [];

	public static cargar(formas: DatosHabitacion[]): void {
		RegistroDeHabitaciones.formas = [...formas];
	}

	/** Todas, en el orden de los datos. */
	public static todas(): readonly DatosHabitacion[] {
		return RegistroDeHabitaciones.formas;
	}

	/** La que le toca a `valor` (entre 0 y 1) según los pesos. Lanza un error si no hay ninguna. */
	public static porPeso(valor: number): DatosHabitacion {
		const { formas } = RegistroDeHabitaciones;
		if (!formas.length) throw new Error('No hay formas de habitación (habitaciones.json)');
		const total = formas.reduce((suma, { peso }) => suma + peso, 0);
		let acumulado = 0;
		return formas.find(({ peso }) => {
			acumulado += peso / total;
			return valor < acumulado;
		}) ?? formas[formas.length - 1];
	}

}
