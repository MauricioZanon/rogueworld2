import { PosicionLocal, sonIguales } from '../../../mapa/Posicion';
import Tile from '../../../mapa/Tile';

/**
 * Lo que obliga a redibujar toda la pantalla: si cambia, cambian los tiles en pantalla o cómo se ven todos.
 * Los tiles modificados no están acá: se redibujan de a uno (ver `PlanificadorDeDibujado`).
 */
export type EstadoPantalla = {
	/**
	 * `calcularFOV` crea un `Set` nuevo cada vez, así que alcanza con comparar la referencia. El brillo de cada tile
	 * (`visionComp.brillo`) se calcula junto con él: si cambia la luz, cambia el `Set`.
	 */
	tilesVisibles: Set<Tile>;
	posicion: PosicionLocal;
	/** El jugador duerme: no ve nada (ver `queSeVe`). */
	durmiendo?: boolean;
	/** El interruptor "ver todo" del menú de debug (DBGM-4 de `specs/archivo/menu-de-debug.md`): todos los tiles se ven. */
	verTodo?: boolean;
};

/** Recuerda el último estado dibujado para no redibujar toda la pantalla si no cambió. */
export default class DetectorDeCambios {

	private ultimo: EstadoPantalla | null = null;

	/** Devuelve si el estado difiere del de la llamada anterior, y lo guarda para la próxima. */
	public huboCambios(estado: EstadoPantalla): boolean {
		const hubo = !this.ultimo ||
			this.ultimo.tilesVisibles !== estado.tilesVisibles ||

			!!this.ultimo.durmiendo !== !!estado.durmiendo ||
			!!this.ultimo.verTodo !== !!estado.verTodo ||
			!sonIguales(this.ultimo.posicion, estado.posicion);
		this.ultimo = { ...estado, posicion: { ...estado.posicion } };
		return hubo;
	}

}
