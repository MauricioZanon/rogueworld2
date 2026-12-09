import { DatosInventario } from '../../datos/esquemas/componentes';
import type Item from '../Item';
import type { Ranura } from '../ranuras';

/**
 * Los items iniciales y el equipo inicial vienen de los datos; los items que lleva y los que tiene puestos son estado
 * de la partida. El peso máximo es un stat derivado (`Stats.valor(actor, 'pesoMaximo')`).
 */
export type InventarioComp = Omit<DatosInventario, 'pesoMaximo'> & {
	/** Los que lleva y no tiene puestos, en orden. */
	items: Item[],
	/**
	 * Lo que tiene puesto, por ranura (ver `equipo.ts`): un arma a dos manos está solo en `manoPrincipal`. Lo equipado
	 * no está en `items`, pero pesa igual. Un actor armado a mano en los tests puede no tenerlo.
	 */
	equipo?: Partial<Record<Ranura, Item>>,
};
