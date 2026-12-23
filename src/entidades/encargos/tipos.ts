import type { ChunkPos } from '../../mapa/Posicion';
import type { RegionPos } from '../../mapa/locaciones/regiones';

/** Lo que se pide en cada tipo de encargo (spec `specs/archivo/59-encargos.md`, ENG-2). */
type ConObjetivo =
	/** Esa cantidad del item. */
	| { tipo: 'traer', objetivo: { item: string, cantidad: number } }
	/** El grupo de la fauna de ese chunk: de qué especie es y cuántos eran al ofrecerlo. */
	| { tipo: 'cazar', objetivo: { chunk: ChunkPos, especie: string, cantidad: number } }
	/** La locación de esa región. */
	| { tipo: 'despejar', objetivo: { region: RegionPos } }
	/** La aldea de destino, por su región. */
	| { tipo: 'llevar', objetivo: { region: RegionPos } };

/** Un encargo que ofrece una aldea en una semana. */
export type Encargo = ConObjetivo & {
	/** Único: el modelo, la aldea, la semana y, en `traer`, el item. */
	id: string,
	/** El id de su tipo en `encargos.json`: el nombre, el plazo y la recompensa. */
	modelo: string,
	/** La región de la aldea que lo da. */
	aldea: RegionPos,
	semana: number,
	/** El nivel del mundo de su objetivo. */
	nivel: number,
};

/** Un encargo que tomó un actor (ENR-1): estado, se guarda. */
export type EncargoActivo = Encargo & {
	/** Cuándo falla, en ms de juego. */
	vence: number,
	/** En `cazar` y `despejar`, cuántos de los suyos murieron desde que lo tomó; en los demás no se usa. */
	progreso: number,
	/** `cazar` y `despejar`: ya no quedaba ninguno vivo, y se le avisó. */
	hecho?: true,
};

/** Los encargos que un actor tomó de cada aldea (por la clave de su región) en la última semana en que tomó alguno: no se le ofrecen de nuevo. */
export type EncargosTomados = Record<string, { semana: number, ids: string[] }>;
