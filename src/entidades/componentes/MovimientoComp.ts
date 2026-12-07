import Tile from '../../mapa/Tile';
import Entidad from '../Entidad';
import Componente from './Componente';

type Movimiento = "walk"

export type Vigilancia = {
	path: Tile[];
	enemigosVisibles: Set<Entidad>;
	salud: number;
};

export default class MovimientoComp implements Componente {

	public path: Array<Tile> = [];

	/**
	 * Lo que veía el jugador al empezar su turno anterior siguiendo `path` (ver `PlayerAI`). Solo vale para ese
	 * camino: si `path` es otro array (un clic nuevo), se vuelve a empezar.
	 */
	public vigilancia?: Vigilancia;

	public constructor (
        public tipoMovimiento: Movimiento = "walk"
	) {}

}