import EntidadFactory from '../../entidades/EntidadFactory';
import Mapa from '../Mapa';
import { obtenerGlobal, obtenerLocal, PosicionGlobal } from '../Posicion';
import Tile from '../Tile';
import { Planta, Punto } from './planta';

/** Los tiles de una planta en el mapa. */
export type TilesDeHabitacion = { pisos: Tile[], macizos: Tile[], paredes: Tile[] };

/** Una habitación del dungeon (spec `specs/archivo/47-variantes-de-locaciones.md`, FOR-7): al crearla, pone sus pisos y paredes en el mapa. */
export default class HabitacionDungeon {
	/** Los pisos, sin las paredes ni los macizos. */
	public readonly pisos: ReadonlySet<Tile>;
	/** Las paredes de afuera, donde van las puertas. */
	public readonly paredes: ReadonlySet<Tile>;
	/** Las columnas y los bloques de adentro: nunca tienen una puerta. */
	public readonly macizos: ReadonlySet<Tile>;
	/** El piso más cercano al centro del rectángulo que ocupan los pisos: en un anillo, al costado del bloque. */
	public readonly centro: Tile;

	/** `forma` es el id de la forma en `habitaciones.json`. */
	public constructor (public readonly forma: string, { pisos, macizos, paredes }: TilesDeHabitacion) {
		this.pisos = new Set(pisos);
		this.macizos = new Set(macizos);
		this.paredes = new Set(paredes);
		pisos.forEach((tile) => {
			tile.terreno = EntidadFactory.obtenerDefinicion('brick_floor');
		});
		[...macizos, ...paredes].forEach((tile) => {
			tile.terreno = EntidadFactory.obtenerDefinicion('brick_wall');
		});
		this.centro = centroDe(pisos);
	}

	/** Los tiles del mapa de la planta, con la esquina de su dibujo en `esquina`: todavía no cambia nada. */
	public static tilesDe({ pisos, macizos, paredes }: Planta, esquina: PosicionGlobal): TilesDeHabitacion {
		const enElMapa = ({ x, y }: Punto): Tile => Mapa.obtenerTile(obtenerLocal({ x: esquina.x + x, y: esquina.y + y, z: esquina.z }));
		return { pisos: pisos.map(enElMapa), macizos: macizos.map(enElMapa), paredes: paredes.map(enElMapa) };
	}
}

function centroDe(pisos: Tile[]): Tile {
	const globales = pisos.map((tile) => ({ tile, ...obtenerGlobal(tile.posicion) }));
	const medio = (valores: number[]): number => Math.floor((Math.min(...valores) + Math.max(...valores)) / 2);
	const centro = { x: medio(globales.map(({ x }) => x)), y: medio(globales.map(({ y }) => y)) };
	const distancia = ({ x, y }: { x: number, y: number }): number => ((x - centro.x) ** 2) + ((y - centro.y) ** 2);
	return globales.reduce((mejor, piso) => (distancia(piso) < distancia(mejor) ? piso : mejor)).tile;
}
