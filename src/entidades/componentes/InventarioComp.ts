import { DatosInventario } from '../../datos/esquemas/componentes';
import type Item from '../Item';

/** El peso máximo (y los items iniciales) vienen de los datos; los items que lleva son estado de la partida. */
export type InventarioComp = DatosInventario & {
	items: Item[],
};
