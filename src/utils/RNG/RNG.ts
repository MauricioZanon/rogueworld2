import FastSimplexNoise from '@webvoxel/fast-simplex-noise';

export type Semilla = number | string;

type GeneradorAleatorio = () => number;

/** Lo que hace falta para seguir la secuencia desde donde estaba (el guardado de la partida). */
export type EstadoDelRNG = { semilla: Semilla, estado: number };

/** Un mulberry32 cuyo estado se puede leer y fijar. */
type Mulberry32 = { estado: number, siguiente: GeneradorAleatorio };

/**
 * Fuente única de azar del juego. Todo número aleatorio debe salir de acá (nunca de Math.random),
 * para que con la misma semilla el mundo y el comportamiento de la IA sean reproducibles.
 */
export default abstract class RNG {

	private static semilla: Semilla;
	private static generador: Mulberry32;
	private static noiseGen: FastSimplexNoise;
	/** Base de `getAleatorioDePosicion`, derivada de la semilla. */
	private static semillaDePosiciones: number;
	/** Los generadores de `getRuidoSuave`, por canal y forma: se crean al pedirlos y se descartan al cambiar la semilla. */
	private static ruidosSuaves = new Map<string, FastSimplexNoise>();

	/**
	 * Reinicia la secuencia de números aleatorios y el generador de ruido.
	 * Las semillas se comparan como texto: 1 y "1" generan la misma secuencia.
	 */
	public static setSemilla(semilla: Semilla): void {
		const semillaNumerica = hashear(String(semilla));
		RNG.semilla = semilla;
		RNG.generador = crearMulberry32(semillaNumerica);
		// El ruido usa su propio generador: así el terreno depende solo de la semilla y las coordenadas,
		// y no de cuántos números aleatorios se pidieron antes de generar cada chunk.
		RNG.noiseGen = new FastSimplexNoise({
			frequency: 0.01, max: 255, min: 0, octaves: 8,
			random: crearMulberry32(hashear(`${ semilla }-ruido`)).siguiente,
		});
		RNG.semillaDePosiciones = hashear(`${ semilla }-posiciones`);
		RNG.ruidosSuaves = new Map();
	}

	public static obtenerSemilla(): Semilla {
		return RNG.semilla;
	}

	/** La semilla y el punto de la secuencia en que está: con `restaurarEstado`, la secuencia sigue igual. */
	public static obtenerEstado(): EstadoDelRNG {
		return { semilla: RNG.semilla, estado: RNG.generador.estado };
	}

	/** Fija la semilla (y con ella el ruido) y sigue la secuencia desde el estado guardado con `obtenerEstado`. */
	public static restaurarEstado({ semilla, estado }: EstadoDelRNG): void {
		RNG.setSemilla(semilla);
		RNG.generador.estado = estado;
	}

	/** Número entre 0 (incluido) y 1 (excluido). */
	public static getRandom(): number {
		return RNG.generador.siguiente();
	}

	/** Entero entre 0 (incluido) y `maximo` (excluido): sirve como índice de una lista de largo `maximo`. */
	public static getRandomHasta(maximo: number): number {
		return Math.floor(RNG.getRandom() * maximo);
	}

	/** Entero entre `minimo` y `maximo`, los dos incluidos. */
	public static getRandomEntre(minimo: number, maximo: number): number {
		return RNG.getRandomHasta(maximo - minimo + 1) + minimo;
	}

	/**
	 * Corre `accion` con una secuencia aparte, derivada de la semilla y de `clave` (spec `specs/archivo/30-locaciones-procedurales.md`, LOCG-1): lo
	 * que pide al `RNG` depende solo de eso, no de cuántos números se pidieron antes. Al terminar (aunque lance un error), la
	 * secuencia principal sigue donde estaba. No cambia el ruido ni `getAleatorioDePosicion`. Las locaciones se construyen así.
	 */
	public static conSecuencia<T>(clave: string, accion: () => T): T {
		const principal = RNG.generador;
		RNG.generador = crearMulberry32(hashear(`${ RNG.semilla }-secuencia-${ clave }`));
		try {
			return accion();
		} finally {
			RNG.generador = principal;
		}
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

	/**
	 * Un ruido 2D suave, entre 0 y 1, de frecuencia 1 (quien lo pide escala las coordenadas): el clima de los biomas (spec
	 * `specs/archivo/29-biomas.md`, BIOC-1). Por omisión, de `OCTAVAS_DEL_RUIDO_SUAVE` octavas con persistencia 0,5; menos
	 * octavas o menos persistencia dan un ruido con menos detalle chico. Cada `canal` tiene su propio generador, derivado de la
	 * semilla, así que no consume números de la secuencia ni cambia `getNoise`.
	 */
	public static getRuidoSuave(canal: number, x: number, y: number, forma: FormaDelRuidoSuave = {}): number {
		const { octavas = OCTAVAS_DEL_RUIDO_SUAVE, persistencia = 0.5 } = forma;
		const clave = `${ canal }|${ octavas }|${ persistencia }`;
		let generador = RNG.ruidosSuaves.get(clave);
		if (!generador) {
			generador = new FastSimplexNoise({
				frequency: 1, max: 1, min: 0, octaves: octavas, persistence: persistencia,
				random: crearMulberry32(hashear(`${ RNG.semilla }-ruido-suave-${ canal }`)).siguiente,
			});
			RNG.ruidosSuaves.set(clave, generador);
		}
		return generador.scaled2D(x, y);
	}

	/**
	 * Número entre 0 (incluido) y 1 (excluido) que depende solo de la semilla y de la posición global, como el ruido:
	 * no consume números de la secuencia, así que no depende del momento en que se pide (por ejemplo, del orden en
	 * que se generan los chunks). Sirve para detalles por tile, como la variación del color de fondo. Cada `canal` da
	 * valores independientes en la misma posición (los recursos usan uno propio, para no repetir el patrón del fondo);
	 * el canal 0 es el de siempre.
	 */
	public static getAleatorioDePosicion(x: number, y: number, z: number, canal = 0): number {
		let hash = RNG.semillaDePosiciones ^ Math.imul(x, 0x27d4eb2d) ^ Math.imul(y, 0x165667b1) ^ Math.imul(z, 0x9e3779b1);
		// Con el canal 0 no cambia nada: así la variación del fondo de los tiles sigue igual.
		if (canal !== 0) hash = Math.imul(hash ^ Math.imul(canal, 0x61c88647), 0x2c1b3c6d);
		// Mezcla final de murmur3: cada bit de la entrada afecta a todos los de la salida.
		hash = Math.imul(hash ^ (hash >>> 16), 0x85ebca6b);
		hash = Math.imul(hash ^ (hash >>> 13), 0xc2b2ae35);
		hash ^= hash >>> 16;
		return (hash >>> 0) / 4294967296;
	}
}

/** Las octavas de `getRuidoSuave` por omisión: pocas, porque es para cambios a gran escala. */
export const OCTAVAS_DEL_RUIDO_SUAVE = 3;

/** Las octavas y la persistencia (cuánto pesa cada octava respecto de la anterior) de `getRuidoSuave`. */
export interface FormaDelRuidoSuave {
	octavas?: number;
	persistencia?: number;
}

/** Generador pseudoaleatorio de 32 bits (mulberry32): rápido y suficiente para un juego. */
function crearMulberry32(estadoInicial: number): Mulberry32 {
	const generador: Mulberry32 = {
		estado: estadoInicial,
		siguiente: () => {
			generador.estado = (generador.estado + 0x6D2B79F5) | 0;
			const estado = generador.estado;
			let t = Math.imul(estado ^ (estado >>> 15), 1 | estado);
			t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
			return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
		},
	};
	return generador;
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
