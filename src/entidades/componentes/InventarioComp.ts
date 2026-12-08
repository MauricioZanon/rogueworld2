import { DatosInventario } from '../../datos/esquemas/componentes';
import type Item from '../Item';

/**
 * Los items iniciales vienen de los datos; los items que lleva son estado de la partida. El peso máximo es un stat
 * derivado (`Stats.valor(actor, 'pesoMaximo')`).
 */
export type InventarioComp = Omit<DatosInventario, 'pesoMaximo'> & {
	items: Item[],
};
