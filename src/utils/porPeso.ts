/** De dónde sale un número entre 0 (incluido) y 1 (excluido): el `RNG` o `getAleatorioDePosicion`. */
export type Azar = () => number;

/** La opción que le toca a `valor` (entre 0 y 1) según los pesos: con pesos iguales, la misma que `RNG.getElementoRandom`. */
export function porPeso<T extends { peso: number }>(opciones: readonly T[], valor: number): T {
	const buscado = valor * opciones.reduce((suma, { peso }) => suma + peso, 0);
	let acumulado = 0;
	for (const opcion of opciones) {
		acumulado += opcion.peso;
		if (buscado < acumulado) return opcion;
	}
	return opciones[opciones.length - 1];
}

/** Una opción al azar según los pesos. Si hay una sola no pide un número: no hay nada que elegir. */
export function elegirPorPeso<T extends { peso: number }>(opciones: readonly T[], azar: Azar): T {
	return opciones.length === 1 ? opciones[0] : porPeso(opciones, azar());
}

/** Una cantidad fija o, entre las dos (incluidas), al azar. */
export function cantidadAlAzar(cantidad: number | { min: number, max: number }, azar: Azar): number {
	if (typeof cantidad === 'number') return cantidad;
	return cantidad.min + Math.floor(azar() * ((cantidad.max - cantidad.min) + 1));
}
