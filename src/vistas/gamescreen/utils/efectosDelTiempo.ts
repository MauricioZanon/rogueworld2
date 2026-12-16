import { IdTiempo } from '../../../mapa/meteorologia/meteorologia';
import RNG from '../../../utils/RNG/RNG';

/**
 * Cómo se ve el tiempo que hace en el mapa (además de lo que acorta la vista): gotas de lluvia, copos de nieve, velos de
 * niebla, la sombra de las nubes y los relámpagos de la tormenta. Es solo de la vista: no cambia nada del juego, no se
 * guarda y no consume el `RNG` (usa `getAleatorioDePosicion`). Sin PIXI: devuelve qué dibujar, en celdas de la pantalla,
 * y `GameScreenVC` lo dibuja en cada frame. La animación sigue el tiempo real, no el reloj del juego: también se mueve con
 * el juego en pausa.
 */

/** Lo que el game loop sabe de una celda de la pantalla: el tiempo que hace en su tile y su brillo. `null`: no se ve. */
export type CeldaDelTiempo = { tiempo: IdTiempo | null; brillo: number } | null;

/** Un rectángulo translúcido sobre una celda (la niebla, las nubes, la penumbra de la lluvia o el destello de un rayo). */
export type Velo = { i: number; j: number; color: number; alfa: number };
/** Una gota: un trazo de la cola (`x1`, `y1`) a la punta (`x2`, `y2`), en celdas (con decimales). */
export type Gota = { x1: number; y1: number; x2: number; y2: number; color: number; alfa: number };
/** Un copo: un punto en `x`, `y` (celdas, con decimales), de `radio` en fracción de celda. */
export type Copo = { x: number; y: number; radio: number; color: number; alfa: number };

export type DibujoDelTiempo = { velos: Velo[]; gotas: Gota[]; copos: Copo[] };

/** Las partículas de un tiempo: gotas (trazos) o copos (puntos). La velocidad, en celdas por segundo. */
type EstiloDeParticulas = {
	forma: 'gota' | 'copo';
	/** Cuántas partículas hay por celda, en promedio. */
	densidad: number;
	velocidad: { x: number; y: number };
	/** El largo del trazo de una gota, en celdas. */
	largo?: number;
	/** El radio de un copo, en fracción de celda. */
	radio?: number;
	/** Cuánto se mece un copo de un lado al otro, en celdas. */
	vaiven?: number;
	color: number;
	alfa: number;
};

export const PARTICULAS_DEL_TIEMPO: Readonly<Partial<Record<IdTiempo, EstiloDeParticulas>>> = Object.freeze({
	lluvia: { forma: 'gota', densidad: 0.08, velocidad: { x: -3, y: 20 }, largo: 0.6, color: 0x8fb4ff, alfa: 0.5 },
	tormenta: { forma: 'gota', densidad: 0.16, velocidad: { x: -8, y: 26 }, largo: 0.85, color: 0xa6c4ff, alfa: 0.6 },
	nieve: { forma: 'copo', densidad: 0.06, velocidad: { x: 0.3, y: 1.5 }, radio: 0.08, vaiven: 0.5, color: 0xffffff, alfa: 0.85 },
	ventisca: { forma: 'copo', densidad: 0.22, velocidad: { x: 13, y: 3 }, radio: 0.06, vaiven: 0.25, color: 0xeef3ff, alfa: 0.8 },
});

/**
 * Un velo sobre cada celda con ese tiempo: su opacidad va de `minimo` a `maximo` según un ruido suave del mundo (de
 * `escala` tiles) que se corre `deriva` tiles por segundo. Con `minimo` igual a `maximo` es parejo.
 */
type EstiloDeVelo = { color: number; minimo: number; maximo: number; escala: number; deriva: number };

export const VELOS_DEL_TIEMPO: Readonly<Partial<Record<IdTiempo, EstiloDeVelo>>> = Object.freeze({
	// La sombra de las nubes: manchas oscuras y grandes que pasan despacio. La escala grande y la opacidad baja hacen que de
	// una celda a la siguiente casi no cambie: así no se nota un borde.
	nublado: { color: 0x000000, minimo: 0, maximo: 0.18, escala: 18, deriva: 0.25 },
	niebla: { color: 0xc4c9cf, minimo: 0.18, maximo: 0.42, escala: 4, deriva: 0.4 },
	// Solo un tinte azulado: lo que oscurecen ya está en el brillo de los tiles (`luz` en `TIPOS_DE_TIEMPO`).
	lluvia: { color: 0x0a1020, minimo: 0.06, maximo: 0.06, escala: 1, deriva: 0 },
	tormenta: { color: 0x0a1020, minimo: 0.1, maximo: 0.1, escala: 1, deriva: 0 },
	ventisca: { color: 0xe8eef5, minimo: 0.15, maximo: 0.32, escala: 3, deriva: 1.5 },
});

/** El destello de un rayo, sobre cada celda con tormenta: blanco, con esta opacidad en su punto más fuerte. */
export const COLOR_DEL_RELAMPAGO = 0xffffff;
export const ALFA_DEL_RELAMPAGO = 0.35;
/** Cada cuántos segundos puede caer un rayo, y la chance de que caiga en cada uno de esos tramos. */
export const SEGUNDOS_ENTRE_RELAMPAGOS = 5;
export const CHANCE_DE_RELAMPAGO = 0.4;

/** El canal de `getAleatorioDePosicion` de la vista: así no repite los patrones del mapa. */
const CANAL_VISUAL = 911;
/** Lo que se ve a oscuras: la opacidad de lo que dibuja el tiempo se multiplica por esto como mínimo (con brillo 0). */
const VISIBLE_A_OSCURAS = 0.3;

function azar(a: number, b: number, c = 0): number {
	return RNG.getAleatorioDePosicion(a, b, c, CANAL_VISUAL);
}

/** El resto siempre positivo, también de un número negativo. */
function modulo(n: number, m: number): number {
	return ((n % m) + m) % m;
}

/** Ruido de valor entre 0 y 1, continuo: el azar de los vértices de la grilla, interpolado suavemente. */
export function ruidoVisual(x: number, y: number, canal = 0): number {
	const x0 = Math.floor(x);
	const y0 = Math.floor(y);
	const suave = (t: number): number => t * t * (3 - (2 * t));
	const fx = suave(x - x0);
	const fy = suave(y - y0);
	const arriba = (azar(x0, y0, canal) * (1 - fx)) + (azar(x0 + 1, y0, canal) * fx);
	const abajo = (azar(x0, y0 + 1, canal) * (1 - fx)) + (azar(x0 + 1, y0 + 1, canal) * fx);
	return (arriba * (1 - fy)) + (abajo * fy);
}

/**
 * Cuánto brilla el relámpago en ese momento, de 0 a 1: en cada tramo de `SEGUNDOS_ENTRE_RELAMPAGOS` cae uno con
 * `CHANCE_DE_RELAMPAGO`, en un momento al azar del tramo: un fogonazo, un parpadeo y se apaga en algo más de medio segundo.
 */
export function destelloDeRelampago(segundos: number): number {
	const tramo = Math.floor(segundos / SEGUNDOS_ENTRE_RELAMPAGOS);
	if (azar(tramo, 0, 1) >= CHANCE_DE_RELAMPAGO) return 0;
	const inicio = (tramo * SEGUNDOS_ENTRE_RELAMPAGOS) + (azar(tramo, 0, 2) * (SEGUNDOS_ENTRE_RELAMPAGOS - 1));
	const t = segundos - inicio;
	if (t < 0) return 0;
	if (t < 0.1) return 1;
	if (t < 0.18) return 0.25;
	if (t < 0.8) return 0.8 * (1 - ((t - 0.18) / 0.62));
	return 0;
}

/** Cuánto se ve lo que dibuja el tiempo con ese brillo: de noche, poco. */
function factorDeBrillo(brillo: number): number {
	return VISIBLE_A_OSCURAS + ((1 - VISIBLE_A_OSCURAS) * Math.max(0, Math.min(1, brillo)));
}

type Area = { ancho: number; alto: number };
type Punto = { x: number; y: number };

/**
 * Lo que hay que dibujar del tiempo en la pantalla en ese momento (`segundos`, de tiempo real). `celda(i, j)` dice el
 * tiempo y el brillo de cada celda visible; `origen` es la posición global del tile de la celda (0, 0), para que la
 * lluvia, la nieve y la niebla queden quietas en el mundo cuando el jugador camina. Las partículas de un tiempo solo se
 * dibujan en las celdas visibles con ese tiempo, y nada de lo que no se ve ni bajo tierra.
 */
export function efectosDelTiempo(
	celda: (i: number, j: number) => CeldaDelTiempo, area: Area, origen: Punto, segundos: number
): DibujoDelTiempo {
	const dibujo: DibujoDelTiempo = { velos: [], gotas: [], copos: [] };
	const presentes = new Set<IdTiempo>();
	const destello = destelloDeRelampago(segundos) * ALFA_DEL_RELAMPAGO;
	for (let i = 0; i < area.ancho; i++) {
		for (let j = 0; j < area.alto; j++) {
			const datos = celda(i, j);
			if (!datos?.tiempo) continue;
			presentes.add(datos.tiempo);
			const velo = VELOS_DEL_TIEMPO[datos.tiempo];
			if (velo) {
				const ruido = velo.minimo === velo.maximo
					? 0
					: ruidoVisual(((origen.x + i) / velo.escala) + (segundos * velo.deriva / velo.escala), (origen.y + j) / velo.escala, 3);
				const alfa = (velo.minimo + ((velo.maximo - velo.minimo) * ruido)) * factorDeBrillo(datos.brillo);
				if (alfa > 0.005) dibujo.velos.push({ i, j, color: velo.color, alfa });
			}
			// El rayo ilumina aunque sea de noche.
			if (datos.tiempo === 'tormenta' && destello > 0) {
				dibujo.velos.push({ i, j, color: COLOR_DEL_RELAMPAGO, alfa: destello });
			}
		}
	}
	for (const id of presentes) {
		const estilo = PARTICULAS_DEL_TIEMPO[id];
		if (estilo) agregarParticulas(dibujo, id, estilo, celda, area, origen, segundos);
	}
	return dibujo;
}

/**
 * Las partículas de un tiempo: cada una tiene un lugar al azar en un área del tamaño de la pantalla que se repite por
 * todo el mundo, y se mueve a su velocidad (un poco distinta para cada una), así que no hace falta recordar dónde estaba.
 */
function agregarParticulas(
	dibujo: DibujoDelTiempo, id: IdTiempo, estilo: EstiloDeParticulas, celda: (i: number, j: number) => CeldaDelTiempo,
	area: Area, origen: Punto, segundos: number
): void {
	const cantidad = Math.round(estilo.densidad * area.ancho * area.alto);
	const canal = 10 + Object.keys(PARTICULAS_DEL_TIEMPO).indexOf(id);
	const rapidez = Math.hypot(estilo.velocidad.x, estilo.velocidad.y);
	for (let k = 0; k < cantidad; k++) {
		const factor = 0.8 + (0.4 * azar(k, canal, 3));
		const fase = azar(k, canal, 4) * 2 * Math.PI;
		const vaiven = (estilo.vaiven ?? 0) * Math.sin((segundos * 1.5) + fase);
		const x = modulo((azar(k, canal, 1) * area.ancho) + (estilo.velocidad.x * factor * segundos) + vaiven - origen.x, area.ancho);
		const y = modulo((azar(k, canal, 2) * area.alto) + (estilo.velocidad.y * factor * segundos) - origen.y, area.alto);
		const datos = celda(Math.floor(x), Math.floor(y));
		if (datos?.tiempo !== id) continue;
		const alfa = estilo.alfa * factorDeBrillo(datos.brillo);
		if (estilo.forma === 'gota') {
			const largo = estilo.largo ?? 0.5;
			const x1 = x - (estilo.velocidad.x / rapidez * largo);
			const y1 = y - (estilo.velocidad.y / rapidez * largo);
			// La cola no se dibuja fuera del mapa (en el margen de la grilla).
			if (x1 < 0 || y1 < 0 || x1 > area.ancho || y1 > area.alto) continue;
			dibujo.gotas.push({ x1, y1, x2: x, y2: y, color: estilo.color, alfa });
		} else {
			dibujo.copos.push({ x, y, radio: estilo.radio ?? 0.08, color: estilo.color, alfa });
		}
	}
}
