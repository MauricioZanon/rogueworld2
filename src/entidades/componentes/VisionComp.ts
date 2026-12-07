import Tile from '../../mapa/Tile';
import Componente from './Componente';

export class VisionComp implements Componente {

	/** Se reemplaza por un `Set` nuevo cada vez que se recalcula el FOV. */
	public tilesVisibles: Set<Tile> = new Set();

	public constructor(
		public rango: number
	) { }
}
