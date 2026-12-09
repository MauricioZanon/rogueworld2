import { DatosArma, DatosArmadura, DatosArrojadizo, DatosNombre, DatosRender, DatosUso } from '../datos/esquemas/componentes';
import { Flag } from '../types/types';
import { ContadorDeInstancias } from './contadorDeInstancias';
import Definiciones from './Definiciones';
import Entidad from './Entidad';
import { Tipo } from './Tipos';

/**
 * Una instancia de item: una referencia a su definición (por id, ver `Definiciones`), su id de instancia y su estado:
 * la `cantidad` de una pila. Como en `Actor`, los datos de la definición se leen con getters, sin copiarlos, y son de
 * solo lectura.
 * Se crea con `EntidadFactory.crearItem`. Está en un tile (`Tile.items`) o en un inventario (`inventarioComp.items`).
 * Un item apilable es una pila: un solo item con su cantidad. Las pilas iguales se juntan al entrar a un tile o a un
 * inventario (`Tile.agregarItem`, `agregarAlInventario`), y recoger o soltar una parte la separa (`separar`).
 */
export default class Item {

	public readonly idDefinicion: string;
	/** Único en la partida, del mismo contador que los actores (ver `ContadorDeInstancias`). */
	public readonly idInstancia: number;
	private _cantidad: number;

	/** Lanza un error si el id no es de un item, o si la cantidad no es válida para él (ver `validarCantidad`). */
	public constructor(idDefinicion: string, idInstancia: number, cantidad = 1) {
		this.idDefinicion = idDefinicion;
		this.idInstancia = idInstancia;
		if (this.definicion.tipo !== Tipo.ITEM) {
			throw new Error(`${ idDefinicion } no es un item (es ${ this.definicion.tipo })`);
		}
		this.validarCantidad(cantidad);
		this._cantidad = cantidad;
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

	/** Si se empuña: el daño del arma (ver `equipo.ts`). */
	public get armaComp(): DatosArma | undefined {
		return this.definicion.armaComp;
	}

	/** Si se lleva puesto: su ranura y lo que da (ver `equipo.ts`). */
	public get armaduraComp(): DatosArmadura | undefined {
		return this.definicion.armaduraComp;
	}

	/** Si se come, se bebe o se usa: lo que hace (ver `acciones/Usar.ts`). */
	public get usoComp(): DatosUso | undefined {
		return this.definicion.usoComp;
	}

	/** Si se arroja bien: su daño al arrojarlo (ver `distancia.ts`). */
	public get arrojadizoComp(): DatosArrojadizo | undefined {
		return this.definicion.arrojadizoComp;
	}

	/** Si varias unidades forman una pila. */
	public get apilable(): boolean {
		return !!this.definicion.apilable;
	}

	/** Las unidades de la pila: 1 en un item que no es apilable. La cambian `juntar` y `separar`. */
	public get cantidad(): number {
		return this._cantidad;
	}

	/** En kg, el de una unidad. */
	public get pesoUnitario(): number {
		return this.definicion.peso ?? 0;
	}

	/** En kg, el de toda la pila. */
	public get peso(): number {
		return this.pesoUnitario * this._cantidad;
	}

	/** El nombre visible para esa cantidad: el nombre para 1 y `<cantidad> <plural>` para más (`5 arrows`). */
	public nombreConCantidad(cantidad = this._cantidad): string {
		const { nombre, plural } = this.nombreComp;
		return cantidad === 1 ? nombre : `${ cantidad } ${ plural ?? nombre }`;
	}

	/** Si `otro` se puede juntar con este: otra instancia, apilable, de la misma definición. */
	public apilaCon(otro: Item): boolean {
		return otro !== this && this.apilable && otro.idDefinicion === this.idDefinicion;
	}

	/** Le suma la cantidad de `otro`, que no se vuelve a usar. Lanza un error si no apila con él. */
	public juntar(otro: Item): void {
		if (!this.apilaCon(otro)) {
			throw new Error(`No se puede juntar ${ otro.idDefinicion } ${ otro.idInstancia } con ${ this.idDefinicion } ${ this.idInstancia }`);
		}
		this._cantidad += otro._cantidad;
	}

	/**
	 * Separa esa cantidad de la pila: con la cantidad completa devuelve este mismo item; con menos, se la resta y
	 * devuelve un item nuevo, con otro id de instancia. Lanza un error si la cantidad no es entera o está fuera de
	 * 1..`cantidad`.
	 */
	public separar(cantidad: number): Item {
		if (!this.esCantidadValida(cantidad)) {
			throw new Error(`No se puede separar la cantidad ${ cantidad } de ${ this.idDefinicion } ${ this.idInstancia } (tiene ${ this._cantidad })`);
		}
		if (cantidad === this._cantidad) return this;
		this._cantidad -= cantidad;
		return new Item(this.idDefinicion, ContadorDeInstancias.siguiente(), cantidad);
	}

	/** Si se puede mover esa cantidad de la pila: un entero de 1 a `cantidad`. */
	public esCantidadValida(cantidad: number): boolean {
		return Number.isInteger(cantidad) && cantidad >= 1 && cantidad <= this._cantidad;
	}

	private validarCantidad(cantidad: number): void {
		if (!Number.isInteger(cantidad) || cantidad < 1) {
			throw new Error(`${ this.idDefinicion }: la cantidad tiene que ser un entero mayor que 0 (es ${ cantidad })`);
		}
		if (cantidad > 1 && !this.apilable) {
			throw new Error(`${ this.idDefinicion } no es apilable: la cantidad no puede ser ${ cantidad }`);
		}
	}

}
