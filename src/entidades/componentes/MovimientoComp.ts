import { DatosMovimiento } from '../../datos/esquemas/componentes';
import Tile from '../../mapa/Tile';
import Entidad from '../Entidad';

export type Vigilancia = {
	path: Tile[];
	enemigosVisibles: Set<Entidad>;
	salud: number;
};

/** El tipo de movimiento viene de los datos; el resto es estado de la partida. */
export type MovimientoComp = DatosMovimiento & {
	path?: Tile[],

	/**
	 * Lo que veía el jugador al empezar su turno anterior siguiendo `path` (ver `PlayerAI`). Solo vale para ese
	 * camino: si `path` es otro array (un clic nuevo), se vuelve a empezar.
	 */
	vigilancia?: Vigilancia,
};
