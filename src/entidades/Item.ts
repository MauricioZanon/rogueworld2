import { DatosNombre, DatosRender } from '../datos/esquemas/componentes';
import { Flag } from '../types/types';
import Definiciones from './Definiciones';
import Entidad from './Entidad';
import { Tipo } from './Tipos';

/**
 * Una instancia de item: una referencia a su definición (por id, ver `Definiciones`) y su id de instancia. Como en
 * `Actor`, los datos de la definición se leen con getters, sin copiarlos, y son de solo lectura. Todavía no tiene
 * estado propio (cantidad, desgaste...).
 * Se crea con `EntidadFactory.crearItem`. Está en un tile (`Tile.items`) o en un inventario (`inventarioComp.items`).
 */
export default class Item {

	public readonly idDefinicion: string;
	/** Único en la partida, del mismo contador que los actores (ver `ContadorDeInstancias`). */
	public readonly idInstancia: number;

	public constructor(idDefinicion: string, idInstancia: number) {
		this.idDefinicion = idDefinicion;
		this.idInstancia = idInstancia;
		if (this.definicion.tipo !== Tipo.ITEM) {
			throw new Error(`${ idDefinicion } no es un item (es ${ this.definicion.tipo })`);
		}
	}

	/** La definición compartida e inmutable. Se busca por id en cada lectura: ve los datos recargados. */
	public get definicion(): Entidad {
		return Definiciones.obtener(this.idDefinicion);
	}

	public get id(): string {
		return this.idDefinicion;
	}

	public get tipo(): Tipo {
		return this.definicion.tipo;
	}

	public get flags(): Set<Flag> {
		return this.definicion.flags;
	}

	public get nombreComp(): DatosNombre {
		return this.definicion.nombreComp;
	}

	public get renderComp(): DatosRender {
		return this.definicion.renderComp;
	}

	/** En kg. */
	public get peso(): number {
		return this.definicion.peso ?? 0;
	}

}
