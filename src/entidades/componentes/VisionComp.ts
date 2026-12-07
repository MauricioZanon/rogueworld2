import Tile from '../../mapa/Tile';
import Componente from './Componente';

export class VisionComp implements Componente {

	/** Se reemplaza por un `Set` nuevo cada vez que se recalcula el FOV. */
	public tilesVisibles: Set<Tile> = new Set();

	/**
	 * Los tiles que se vieron alguna vez, con el símbolo que tenían la última vez que se vieron (feature o terreno,
	 * nunca actores). Si un tile cambia mientras no se ve, se sigue recordando como era. La crea `calcularFOV`:
	 * las entidades del JSON traen el componente sin ella.
	 */
	public memoria?: Map<Tile, string>;

	public constructor(
		public rango: number
	) { }
}
