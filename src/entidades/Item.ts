import {
	DatosArma, DatosArmadura, DatosArrojadizo, DatosCebo, DatosCualidades, DatosLectura, DatosLuzItem, DatosMunicion, DatosNombre, DatosPergamino, DatosRecoleccion, DatosRender, DatosSemilla, DatosUso
} from '../datos/esquemas/componentes';
import type { DatosReparacion } from '../datos/esquemas/definiciones';
import { Flag } from '../types/types';
import { Tiempo } from '../utils/tiempo/Tiempo';
import { ContadorDeInstancias } from './contadorDeInstancias';
import Definiciones from './Definiciones';
import { EstadoDeDesgaste, estadoDeDesgaste } from './durabilidad';
import Entidad from './Entidad';
import { congelado, podrido, restanteParaPudrirse, revisar } from './perecedero';
import { Tipo } from './Tipos';

/** Cómo se dice en el nombre cada estado de desgaste (DUI-1 de `specs/archivo/54-desgaste-y-reparacion.md`); entero, nada. */
export const NOMBRES_DE_DESGASTE: Readonly<Record<EstadoDeDesgaste, string | undefined>> = Object.freeze({
	entero: undefined, gastado: 'worn', muyGastado: 'badly worn', roto: 'broken',
});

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
	/**
	 * Un item de luz (`luzComp`, spec `specs/archivo/16-luz-y-fuego.md`, ANT-1): si está encendido y cuánto combustible le queda, en ms
	 * de juego (empieza lleno). Estado de la instancia: los cambian `luces.ts` y las acciones de encender, apagar y
	 * recargar. Sin `luzComp`, `false` y 0.
	 */
	public encendida = false;
	public restante = 0;
	/**
	 * Un item perecedero (PUD-1 de `specs/archivo/55-agricultura-y-conservacion.md`; ver `perecedero.ts`): cuánto se pudrió, en segundos a
	 * temperatura normal, y hasta cuándo se contó, en ms del reloj de la partida. Estado de la instancia, que se guarda. Se leen con
	 * `podrido`, `congelado` y `restanteParaPudrirse`, que los ponen al día. Sin `perecedero`, `undefined`.
	 */
	public podredumbre?: number;
	public revisadoEn?: number;
	/** Un perecedero congelado: los ms de juego que le faltan para descongelarse (PUD-2). Sin el campo, no lo está. */
	public porDescongelar?: number;
	/**
	 * Cuándo se lo compró un mercader al jugador, en ms de juego (RNM-1 de `specs/archivo/53-renovacion-del-mundo.md`): pasados
	 * `DIAS_PARA_DESCARTAR`, lo descarta al reponer (`reposicion.ts`). Estado del item; sin el campo, no se lo compró a nadie.
	 */
	public compradoEn?: number;
	/**
	 * Los usos que le quedan, si se gasta (DUR-4 de `specs/archivo/54-desgaste-y-reparacion.md`). Estado del item; sin el campo, está entero. Se lee con
	 * `durabilidadDe` (`durabilidad.ts`) y lo cambian `gastar` y `dejarEntero` (`desgaste.ts`).
	 */
	public durabilidad?: number;
	/**
	 * Un cadáver del que se va a levantar una criatura (CRR-4 de `specs/archivo/61-criaturas.md`; ver `mapa/caidos.ts`): cuándo, en ms de juego, y el
	 * id de quién. Estado del item, que se guarda; sin los campos, no se levanta nadie.
	 */
	public seLevantaEn?: number;
	public quienSeLevanta?: string;

	/** Lanza un error si el id no es de un item, o si la cantidad no es válida para él (ver `validarCantidad`). */
	public constructor(idDefinicion: string, idInstancia: number, cantidad = 1) {
		this.idDefinicion = idDefinicion;
		this.idInstancia = idInstancia;
		if (this.definicion.tipo !== Tipo.ITEM) {
			throw new Error(`${ idDefinicion } no es un item (es ${ this.definicion.tipo })`);
		}
		this.validarCantidad(cantidad);
		this._cantidad = cantidad;
		this.restante = this.combustibleMaximo;
		if (this.perecedero !== undefined) {
			this.podredumbre = 0;
			this.revisadoEn = Tiempo.obtenerTranscurrido();
		}
	}

	/** Segundos de juego que tarda en pudrirse uno nuevo a temperatura normal, o `undefined` si no se pudre. */
	public get perecedero(): number | undefined {
		return this.definicion.perecedero;
	}

	/** Si se pudrió, contando hasta ahora (POD-1). Un item que no es perecedero nunca está podrido. */
	public get podrido(): boolean {
		return podrido(this);
	}

	/** Si está congelado (PUD-2): no se pudre, pero no se come. */
	public get congelado(): boolean {
		return congelado(this);
	}

	/**
	 * Los ms de juego que le faltan para pudrirse al ritmo de ahora, donde está (0 si ya está podrido, `Infinity` si está congelado), o
	 * `undefined` si no se pudre.
	 */
	public get restanteParaPudrirse(): number | undefined {
		return restanteParaPudrirse(this);
	}

	/** Si da luz encendido y equipado (la antorcha, el farol). */
	public get luzComp(): DatosLuzItem | undefined {
		return this.definicion.luzComp as DatosLuzItem | undefined;
	}

	/** El combustible lleno de un item de luz, en ms de juego (0 si no es una luz). */
	public get combustibleMaximo(): number {
		return (this.luzComp?.duracion ?? 0) * 1000;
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

	/** Si es una semilla: el cultivo que siembra (ver `acciones/Sembrar.ts`). */
	public get semillaComp(): DatosSemilla | undefined {
		return this.definicion.semillaComp;
	}

	/** Si se arroja bien: su daño al arrojarlo (ver `distancia.ts`). */
	public get arrojadizoComp(): DatosArrojadizo | undefined {
		return this.definicion.arrojadizoComp;
	}

	/** Si es una munición que suma daño al disparo (ver `ataqueADistancia` en `combate.ts`). */
	public get municionComp(): DatosMunicion | undefined {
		return this.definicion.municionComp;
	}

	/** Si sirve de herramienta: sus cualidades con su nivel (ver `herramientas.ts`). */
	public get cualidades(): DatosCualidades | undefined {
		return this.definicion.cualidades;
	}

	/** Si se lee: qué recetas enseña y cuánto tarda (ver `lectura.ts`). */
	public get lecturaComp(): DatosLectura | undefined {
		return this.definicion.lecturaComp;
	}

	/** Si es un pergamino: el hechizo que lleva escrito (ver `magia/pergaminos.ts`). */
	public get pergaminoComp(): DatosPergamino | undefined {
		return this.definicion.pergaminoComp;
	}

	/** Si es un recurso (un cadáver que se carnea): lo que da y con qué (ver `recoleccion.ts`). */
	public get recoleccion(): DatosRecoleccion | undefined {
		return this.definicion.recoleccion;
	}

	/** Cuántos usos aguanta entero, o `undefined` si no se gasta. */
	public get durabilidadMaxima(): number | undefined {
		return this.definicion.durabilidad;
	}

	/** Si sirve de carnada: cuánto suma y para qué pez (ver `pesca.ts`). */
	public get cebo(): DatosCebo | undefined {
		return this.definicion.cebo;
	}

	/** Cómo se repara, si no tiene receta (ver `reparacion.ts`). */
	public get reparacion(): DatosReparacion | undefined {
		return this.definicion.reparacion;
	}

	/** Lo que vale una unidad, en monedas, según la definición (sin el campo, no se comercia: ver `comercio.ts`). */
	public get valor(): number | undefined {
		return this.definicion.valor;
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

	/**
	 * El nombre visible para esa cantidad: el nombre para 1 y `<cantidad> <plural>` para más (`5 arrows`). Una luz dice
	 * su estado (LUZI-5 de `specs/archivo/16-luz-y-fuego.md`): `torch (lit, 52 min)`, `lantern (empty)`, `torch (52 min)`; uno
	 * podrido o congelado, que lo está (HERI-5 de `specs/archivo/19-heridas-y-enfermedades.md`): `bread (rotten)`, `bread (frozen)`; uno gastado, cuánto (DUI-1 de `specs/archivo/54-desgaste-y-reparacion.md`): `short sword (worn)`.
	 */
	public nombreConCantidad(cantidad = this._cantidad): string {
		const { nombre, plural } = this.nombreComp;
		const base = cantidad === 1 ? nombre : `${ cantidad } ${ plural ?? nombre }`;
		const estado = this.estadoDeLaComida() ?? this.estadoDeLaLuz() ?? this.nombreDelDesgaste;
		return estado ? `${ base } (${ estado })` : base;
	}

	/** `worn`, `badly worn`, `broken`, o nada si está entero. */
	public get nombreDelDesgaste(): string | undefined {
		return NOMBRES_DE_DESGASTE[estadoDeDesgaste(this)];
	}

	/** `rotten`, `frozen`, o nada. */
	private estadoDeLaComida(): string | undefined {
		if (this.podrido) return 'rotten';
		return this.congelado ? 'frozen' : undefined;
	}

	/** `lit, 52 min`, `empty` o lo que le queda si se usó; nada si no es una luz o está nueva y apagada. */
	private estadoDeLaLuz(): string | undefined {
		if (!this.luzComp) return undefined;
		if (this.restante <= 0) return 'empty';
		// Como el resto de la interfaz (`tiempoRestante`): minutos hasta la hora, después horas.
		const minutos = Math.ceil(this.restante / 60_000);
		const queda = minutos < 60 ? `${ minutos } min` : `${ Math.ceil(this.restante / 3_600_000) } h`;
		if (this.encendida) return `lit, ${ queda }`;
		return this.restante < this.combustibleMaximo ? queda : undefined;
	}

	/**
	 * Si `otro` se puede juntar con este: otra instancia, apilable, de la misma definición y, si es perecedera, las dos
	 * podridas o las dos no (POD-2 de `specs/archivo/19-heridas-y-enfermedades.md`); y los dos comprados por un mercader o los dos
	 * no (RNM-1 de `specs/archivo/53-renovacion-del-mundo.md`: lo comprado se descarta aparte de su mercadería).
	 */
	public apilaCon(otro: Item): boolean {
		return otro !== this && this.apilable && otro.idDefinicion === this.idDefinicion && otro.podrido === this.podrido
			&& (otro.compradoEn === undefined) === (this.compradoEn === undefined);
	}

	/**
	 * Le suma la cantidad de `otro`, que no se vuelve a usar. Si son perecederas, la pila queda con el promedio de las
	 * dos podredumbres, pesado por la cantidad (PUD-4); si una estaba congelada, queda congelada. Lanza un error si no apila con él.
	 */
	public juntar(otro: Item): void {
		if (!this.apilaCon(otro)) {
			throw new Error(`No se puede juntar ${ otro.idDefinicion } ${ otro.idInstancia } con ${ this.idDefinicion } ${ this.idInstancia }`);
		}
		// `apilaCon` ya puso las dos al día.
		if (this.podredumbre !== undefined && otro.podredumbre !== undefined) {
			this.podredumbre = ((this.podredumbre * this._cantidad) + (otro.podredumbre * otro._cantidad)) / (this._cantidad + otro._cantidad);
			this.porDescongelar = Math.max(this.porDescongelar ?? 0, otro.porDescongelar ?? 0) || undefined;
		}
		// Lo comprado en dos veces se descarta con la compra más nueva.
		if (this.compradoEn !== undefined && otro.compradoEn !== undefined) this.compradoEn = Math.max(this.compradoEn, otro.compradoEn);
		this._cantidad += otro._cantidad;
	}

	/**
	 * Separa esa cantidad de la pila: con la cantidad completa devuelve este mismo item; con menos, se la resta y
	 * devuelve un item nuevo, con otro id de instancia (e igual de podrido). Lanza un error si la cantidad no es entera o
	 * está fuera de 1..`cantidad`.
	 */
	public separar(cantidad: number): Item {
		if (!this.esCantidadValida(cantidad)) {
			throw new Error(`No se puede separar la cantidad ${ cantidad } de ${ this.idDefinicion } ${ this.idInstancia } (tiene ${ this._cantidad })`);
		}
		if (cantidad === this._cantidad) return this;
		revisar(this);
		this._cantidad -= cantidad;
		const parte = new Item(this.idDefinicion, ContadorDeInstancias.siguiente(), cantidad);
		// La parte está tan podrida como la pila (POD-2), contada hasta el mismo momento, y es tan comprada como ella (RNM-1).
		parte.podredumbre = this.podredumbre;
		parte.revisadoEn = this.revisadoEn;
		parte.porDescongelar = this.porDescongelar;
		parte.compradoEn = this.compradoEn;
		return parte;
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
