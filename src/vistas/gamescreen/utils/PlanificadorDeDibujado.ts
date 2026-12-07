import Tile, { CambiosDeTiles } from '../../../mapa/Tile';
import DetectorDeCambios, { EstadoPantalla } from './DetectorDeCambios';

/** Una celda de la pantalla: columna `i`, fila `j` y el tile que muestra. */
export type Celda = { i: number; j: number; tile: Tile };

/**
 * Decide qué celdas de la pantalla hay que redibujar en cada frame, sin tocar PIXI (así se puede testear).
 * - Si cambió el FOV, la posición del jugador o la luz, o se modificaron demasiados tiles: todas.
 * - Si no, solo las de los tiles modificados que están en pantalla. Un goblin que camina fuera de la
 *   pantalla (por ejemplo, en otro nivel) no provoca ningún redibujado.
 */
export default class PlanificadorDeDibujado {

	private readonly detector = new DetectorDeCambios();
	/** Las celdas del último redibujado completo, por tile, para encontrar en O(1) las de los tiles modificados. */
	private celdas = new Map<Tile, Celda>();

	/**
	 * Consume los tiles modificados (`Tile.tomarCambios`) desde el frame anterior.
	 * @param obtenerGrilla devuelve los tiles en pantalla (`grilla[i][j]`). Solo se llama si hay que redibujar todo.
	 */
	public planificar(estado: EstadoPantalla, obtenerGrilla: () => Tile[][]): Celda[] {
		const cambios: CambiosDeTiles = Tile.tomarCambios();
		// Siempre se consulta al detector: guarda el estado para el próximo frame.
		const cambioLaPantalla = this.detector.huboCambios(estado);
		if (cambioLaPantalla || cambios.todos) {
			const grilla = obtenerGrilla();
			// Obtener la grilla puede generar chunks: sus tiles se dibujan ahora, no hace falta redibujarlos después.
			Tile.tomarCambios();
			return this.planificarTodo(grilla);
		}
		const celdas: Celda[] = [];
		cambios.tiles.forEach((tile) => {
			const celda = this.celdas.get(tile);
			if (celda) celdas.push(celda);
		});
		return celdas;
	}

	private planificarTodo(grilla: Tile[][]): Celda[] {
		this.celdas = new Map();
		const todas: Celda[] = [];
		grilla.forEach((columna, i) => columna.forEach((tile, j) => {
			const celda = { i, j, tile };
			this.celdas.set(tile, celda);
			todas.push(celda);
		}));
		return todas;
	}

}
