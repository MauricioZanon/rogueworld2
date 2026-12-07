import FastSimplexNoise from '@webvoxel/fast-simplex-noise';

export type Semilla = number | string;

type GeneradorAleatorio = () => number;

/**
 * Fuente única de azar del juego. Todo número aleatorio debe salir de acá (nunca de Math.random),
 * para que con la misma semilla el mundo y el comportamiento de la IA sean reproducibles.
 */
export default abstract class RNG {

	private static semilla: Semilla;
	private static generador: GeneradorAleatorio;
	private static noiseGen: FastSimplexNoise;

	/**
	 * Reinicia la secuencia de números aleatorios y el generador de ruido.
	 * Las semillas se comparan como texto: 1 y "1" generan la misma secuencia.
	 */
	public static setSemilla(semilla: Semilla): void {
		const semillaNumerica = hashear(String(semilla));
		RNG.semilla = semilla;
		RNG.generador = mulberry32(semillaNumerica);
		// El ruido usa su propio generador: así el terreno depende solo de la semilla y las coordenadas,
		// y no de cuántos números aleatorios se pidieron antes de generar cada chunk.
		RNG.noiseGen = new FastSimplexNoise({
			frequency: 0.01, max: 255, min: 0, octaves: 8,
			random: mulberry32(hashear(`${ semilla }-ruido`)),
		});
	}

	public static obtenerSemilla(): Semilla {
		return RNG.semilla;
	}

	/** Número entre 0 (incluido) y 1 (excluido). */
	public static getRandom(): number {
		return RNG.generador();
	}

	/** Entero entre 0 (incluido) y `maximo` (excluido): sirve como índice de una lista de largo `maximo`. */
	public static getRandomHasta(maximo: number): number {
		return Math.floor(RNG.getRandom() * maximo);
	}

	/** Entero entre `minimo` y `maximo`, los dos incluidos. */
	public static getRandomEntre(minimo: number, maximo: number): number {
		return RNG.getRandomHasta(maximo - minimo + 1) + minimo;
	}

	public static getElementoRandom<T>(lista: T[] | Set<T>): T {
		if (lista instanceof Set) {
			lista = Array.of(...lista);
		}
		return lista[RNG.getRandomHasta(lista.length)];
	}

	public static getNoise(x: number, y: number, z: number): number {
		return RNG.noiseGen.scaled([x, y, z]);
	}
}

/** Generador pseudoaleatorio de 32 bits (mulberry32): rápido y suficiente para un juego. */
function mulberry32(estadoInicial: number): GeneradorAleatorio {
	let estado = estadoInicial;
	return () => {
		estado = (estado + 0x6D2B79F5) | 0;
		let t = Math.imul(estado ^ (estado >>> 15), 1 | estado);
		t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
		return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
	};
}

/** Convierte un texto en un entero de 32 bits (FNV-1a). */
function hashear(texto: string): number {
	let hash = 0x811c9dc5;
	for (let i = 0; i < texto.length; i++) {
		hash ^= texto.charCodeAt(i);
		hash = Math.imul(hash, 0x01000193);
	}
	return hash >>> 0;
}

// Sin semilla explícita se usa una al azar. Es el único uso permitido de Math.random en el proyecto.
RNG.setSemilla(Math.floor(Math.random() * 4294967296));
