import EntidadFactory from '../../entidades/EntidadFactory';
import { NombreEntidad } from '../../types/types';
import { PosicionLocal } from '../Posicion';
import Tile from '../Tile';

export default abstract class Excavador {
	public posicion: PosicionLocal;
	public abstract avanzar(): Tile;

	/** Convierte el terreno en su `pisoEquivalente`. Un terreno sin `pisoEquivalente` (por ejemplo, un piso) no cambia. */
	protected excavarTile (tile: Tile): void {
		excavar(tile);
	}
}

export function excavar (tile: Tile): void {
	const piso: NombreEntidad = tile.terreno?.pisoEquivalente;
	if (piso) {
		tile.terreno = EntidadFactory.crearEntidad(piso);
	}
}
