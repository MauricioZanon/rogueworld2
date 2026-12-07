let siguiente = 1;

/**
 * Los ids de las instancias de actores: únicos dentro de una partida. `comenzarNuevaPartida` lo reinicia, y
 * `deserializar` reserva los ids que reconstruye para que los actores nuevos no los repitan.
 */
export const ContadorDeInstancias = {

	siguiente(): number {
		return siguiente++;
	},

	/** Los ids nuevos van a ser mayores que `id`. */
	reservar(id: number): void {
		siguiente = Math.max(siguiente, id + 1);
	},

	reiniciar(): void {
		siguiente = 1;
	},

};
