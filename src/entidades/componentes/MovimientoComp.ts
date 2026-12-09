import { DatosMovimiento } from '../../datos/esquemas/componentes';
import Tile from '../../mapa/Tile';
import type { Observacion } from '../vigilancia';

/** Lo que veía el jugador en su turno anterior siguiendo ese camino (ver `vigilancia.ts`). */
export type Vigilancia = Observacion & {
	path: Tile[];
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
