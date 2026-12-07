import { PosicionLocal } from '../../../mapa/Posicion';
import Tile from '../../../mapa/Tile';

/** Lo que determina qué se ve en pantalla. */
export type EstadoPantalla = {
	/** `Tile.version`: cambia al modificar cualquier tile. */
	versionTiles: number;
	/** `calcularFOV` crea un `Set` nuevo cada vez, así que alcanza con comparar la referencia. */
	tilesVisibles: Set<Tile>;
	posicion: PosicionLocal;
	luz: number;
};

/** Recuerda el último estado dibujado para no redibujar la pantalla si nada cambió. */
export default class DetectorDeCambios {

	private ultimo: EstadoPantalla | null = null;

	/** Devuelve si el estado difiere del de la llamada anterior, y lo guarda para la próxima. */
	public huboCambios(estado: EstadoPantalla): boolean {
		const hubo = !this.ultimo ||
			this.ultimo.versionTiles !== estado.versionTiles ||
			this.ultimo.tilesVisibles !== estado.tilesVisibles ||
			this.ultimo.luz !== estado.luz ||
			!mismaPosicion(this.ultimo.posicion, estado.posicion);
		this.ultimo = { ...estado, posicion: { ...estado.posicion } };
		return hubo;
	}

}

function mismaPosicion(a: PosicionLocal, b: PosicionLocal): boolean {
	return a.cx === b.cx && a.cy === b.cy && a.cz === b.cz && a.tx === b.tx && a.ty === b.ty;
}
