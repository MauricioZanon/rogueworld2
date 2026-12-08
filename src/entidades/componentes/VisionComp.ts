import { DatosVision } from '../../datos/esquemas/componentes';
import Tile from '../../mapa/Tile';

/** El rango viene de los datos; el resto es estado de la partida, que no está hasta que se calcula el FOV. */
export type VisionComp = DatosVision & {
	/** Se reemplaza por un `Set` nuevo cada vez que se recalcula el FOV. */
	tilesVisibles?: Set<Tile>,

	/**
	 * Los tiles que se vieron alguna vez, con el símbolo que tenían la última vez que se vieron (el item de arriba, la
	 * feature o el terreno; nunca actores). Si un tile cambia mientras no se ve, se sigue recordando como era. La crea `calcularFOV`.
	 */
	memoria?: Map<Tile, string>,
};
