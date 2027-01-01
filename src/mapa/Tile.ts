import Entidad from '../entidades/Entidad';
import { puedePisar } from '../entidades/transitabilidad';
import type Item from '../entidades/Item';
import { LugarDeItem, revisar, revisarAlrededor, ubicar } from '../entidades/perecedero';
import { Tipo } from '../entidades/Tipos';
import { atenuarSimbolo, mezclarColores, VARIACION_MAXIMA_FONDO } from '../utils/colores/colores';
import RNG from '../utils/RNG/RNG';
import type Chunk from './Chunk';
import { marcarCambioDeTerreno } from './chunksCargados';
import { FuentesDeLuz } from './fuentesDeLuz';
import { cambiaEnInvierno, claveDelInvierno, terrenoEfectivoEn } from './invierno';
import { obtenerGlobal, PosicionLocal } from './Posicion';
import { RegistroDeCaidos } from './registroDeCaidos';
import { RegistroDeRebrotes } from './registroDeRebrotes';
import { Tiempo } from '../utils/tiempo/Tiempo';

/** Los tiles cuyo contenido cambió desde la última vez que se pidieron, o `todos` si fueron demasiados para guardarlos. */
export type CambiosDeTiles = { todos: boolean; tiles: Set<Tile> };

/** Lo que tiene que tener una feature para que el tile cuente desde cuándo está (`cambioEn`). */
const CON_FECHA = ['rebrota', 'crece', 'lazo', 'rearma', 'nasa', 'hoyo'] as const;

export default class Tile {
	/**
	 * Más modificaciones que esto entre dos frames (por ejemplo, al generar chunks) se tratan como "cambió todo".
	 * Es mayor que la cantidad de celdas de la pantalla, y evita que el registro crezca sin límite si nadie lo consume.
	 */
	public static readonly MAX_MODIFICADOS_REGISTRADOS = 2000;
	private static modificados = new Set<Tile>();
	private static demasiadosModificados = false;

	/** Devuelve los tiles modificados desde la llamada anterior y empieza a registrar de nuevo. La pantalla redibuja solo esos. */
	public static tomarCambios(): CambiosDeTiles {
		const cambios = { todos: Tile.demasiadosModificados, tiles: Tile.modificados };
		Tile.modificados = new Set();
		Tile.demasiadosModificados = false;
		return cambios;
	}

	/** Inmutable: al crear el tile se congela una copia de la posición recibida. */
	public readonly posicion: Readonly<PosicionLocal>;
	/**
	 * Cuánto se desplaza el color de fondo del terreno hacia el de su símbolo (de 0 a `VARIACION_MAXIMA_FONDO`).
	 * Depende solo de la semilla y de la posición, no del terreno: excavar conserva la variación con el color del piso.
	 */
	public readonly variacionFondo: number;
	/** Definiciones compartidas (ver `EntidadFactory.obtenerDefinicion`): el tile no las modifica. */
	private _terreno?: Entidad = null;
	private _feature?: Entidad = null;
	/** El terreno efectivo (RNI-2 de `specs/archivo/53-renovacion-del-mundo.md`) y la clave del día con que se calculó. */
	private _efectivo?: Entidad = null;
	private _claveDelEfectivo: string | null = null;
	/** El terreno efectivo con que se dibujó por última vez: `refrescarInvierno` redibuja si cambió. */
	private _terrenoDibujado?: Entidad = null;
	private _actor: Entidad = null;
	/** La pila de items: el último es el de arriba (el que se ve). */
	private readonly _items: Item[] = [];
	/** El chunk al que pertenece: se lo asigna el chunk al crearse, después de generar el tile. */
	private _chunk: Chunk | null = null;

	/**
	 * Cuándo cambió la feature a una que vuelve a crecer (`rebrota`) o a la etapa de un cultivo (`crece`), en ms de juego (RNR-2 de
	 * `specs/archivo/53-renovacion-del-mundo.md`): lo pone el setter de `feature`, y se guarda con el chunk. En un lazo, hasta cuándo se
	 * revisó; en uno disparado, cuándo atrapó, hasta que el jugador se entera (ver `mapa/trampas.ts`). En una nasa, hasta cuándo se revisó, y
	 * en un hoyo en el hielo, cuándo se hizo (ver `mapa/pesca/`). Sin una de esas, `undefined`.
	 */
	public cambioEn?: number;

	public simbolo: string;
	public colorSimbolo: string;
	public colorFondo = '#000';

	public constructor(posicion: PosicionLocal) {
		this.posicion = Object.freeze({ ...posicion });
		const { x, y, z } = obtenerGlobal(this.posicion);
		this.variacionFondo = RNG.getAleatorioDePosicion(x, y, z) * VARIACION_MAXIMA_FONDO;
	}

	/**
	 * Lo llama el `Chunk` al crearse. Desde ahí, cambiar el terreno, la feature o los items lo marca como modificado
	 * (para el guardado); lo que se hace al generar el tile, antes, no.
	 */
	public asignarChunk(chunk: Chunk): void {
		this._chunk = chunk;
	}

	public get actor(): Entidad {
		return this._actor;
	}

	public set actor(actor: Entidad) {
		if (!actor) {
			this._actor = null;
		} else if (this._actor && this._actor !== actor) {
			// Pisar a otro actor lo dejaría en la cola de turnos sin estar en el mapa (un "fantasma").
			throw new Error(`El tile ${ JSON.stringify(this.posicion) } está ocupado por ${ this._actor.nombreComp.nombre }: no se puede colocar a ${ actor.nombreComp.nombre }`);
		} else if (actor.tipo === Tipo.ACTOR) {
			this._actor = actor;
			// Copia: el actor puede modificar su posición sin cambiar la del tile.
			this._actor.posicion = { ...this.posicion };
			// Quien lleva una luz encendida la mueve con él (LUZ-5 de `specs/archivo/16-luz-y-fuego.md`).
			if (FuentesDeLuz.esPortador(actor)) FuentesDeLuz.marcarCambio();
		} else {
			console.log(actor);
			throw new Error('Se intentó colocar una entidad no actor en el slot de actor ' + actor.nombreComp.nombre);
		}
		this.actualizarGraficos();
	}

	/** El actor, salvo que esté oculto (un emboscador, IAE-1 de `specs/archivo/51-ia-tactica.md`): es el que se dibuja y el que conoce el jugador. */
	public get actorVisible(): Entidad | null {
		return this._actor?.aiComp?.oculto ? null : this._actor;
	}

	/** El terreno de verdad: el que se guarda y el que cambian construir, cavar y recolectar. Para moverse y dibujar, `terrenoEfectivo`. */
	public get terreno(): Entidad {
		return this._terreno;
	}

	/**
	 * El terreno con que se ve y se comporta hoy (RNI-2, RNI-3 de `specs/archivo/53-renovacion-del-mundo.md`): el pasto nevado, el lago
	 * helado (`mapa/invierno.ts`). Lo leen el movimiento, la transitabilidad, el A*, el dibujo, la descripción, la recolección y beber.
	 * Se calcula una vez por día de juego.
	 */
	public get terrenoEfectivo(): Entidad {
		const terreno = this._terreno;
		if (!cambiaEnInvierno(terreno)) return terreno;
		const clave = claveDelInvierno();
		if (this._claveDelEfectivo !== clave) {
			this._efectivo = terrenoEfectivoEn(terreno, this.posicion);
			this._claveDelEfectivo = clave;
		}
		return this._efectivo;
	}

	/**
	 * Redibuja el tile si su terreno efectivo cambió desde la última vez (cambió el día y nevó o se derritió). Lo llama
	 * `Mapa.refrescarInvierno` una vez por hora de juego. No marca el chunk como modificado: el terreno de verdad es el mismo.
	 */
	public refrescarInvierno(): void {
		if (!cambiaEnInvierno(this._terreno) || this.terrenoEfectivo === this._terrenoDibujado) return;
		this.actualizarGraficos();
	}

	public set terreno(terreno: Entidad) {
		const anterior = this._terreno;
		// Lo que se pudrió hasta ahora fue sin el calor del terreno nuevo (o con el del anterior).
		if (this._chunk && !anterior?.calor !== !terreno?.calor) revisarAlrededor(this.posicion);
		const eraOpaco = !!anterior?.flags.has('OPACO');
		if (!terreno) {
			this._terreno = null;
		} else if (terreno.tipo === Tipo.TERRENO) {
			this._terreno = terreno;
		} else {
			console.log(terreno);
			throw new Error('Se intentó colocar una entidad no terreno en el slot de terreno ' + terreno.nombreComp.nombre);
		}
		this._claveDelEfectivo = null;
		// Una puerta que se abre deja pasar la luz (LUZ-5 de `specs/archivo/16-luz-y-fuego.md`).
		if (eraOpaco !== !!this._terreno?.flags.has('OPACO')) FuentesDeLuz.marcarCambio();
		// El magma y los hongos luminosos dan luz (SUB-3 de `specs/archivo/63-subsuelo-profundo.md`).
		FuentesDeLuz.alCambiar(this, anterior, this._terreno);
		// Las habitaciones se calculan de nuevo (TCH-6 de `specs/archivo/56-refugio-y-base.md`).
		if (this._chunk && anterior !== this._terreno) marcarCambioDeTerreno();
		this._chunk?.marcarModificado();
		this.actualizarGraficos();
	}

	public get feature(): Entidad {
		return this._feature;
	}

	public set feature(feature: Entidad) {
		const anterior = this._feature;
		this.contarLoQueSePudrio(anterior, feature);
		if (!feature) {
			this._feature = null;
		} else if (feature.tipo === Tipo.FEATURE) {
			this._feature = feature;
		} else {
			console.log(feature);
			throw new Error('Se intentó colocar una entidad no feature en el slot de feature ' + feature.nombreComp.nombre);
		}
		// Una fogata, un fuego: se registran como fuentes de luz (LUZ-2 de `specs/archivo/16-luz-y-fuego.md`).
		FuentesDeLuz.alCambiar(this, anterior, this._feature);
		// Un arbusto cosechado cuenta los días desde ahora para volver a dar (RNR-2); un cultivo, para pasar de etapa.
		if (this._feature && CON_FECHA.some((campo) => this._feature[campo])) {
			this.cambioEn = Tiempo.obtenerTranscurrido();
			if (this._chunk) RegistroDeRebrotes.agregar(this);
		} else if (this.cambioEn !== undefined) {
			this.olvidarElCambio();
		}
		this._chunk?.marcarModificado();
		this.actualizarGraficos();
	}

	/** Deja de contar desde cuándo está la feature (`cambioEn`): no hay nada más que revisar en el tile. */
	public olvidarElCambio(): void {
		this.cambioEn = undefined;
		RegistroDeRebrotes.quitar(this);
	}

	/** Dónde se pudren sus items: acá, y adentro del contenedor si lo hay (la despensa conserva: PUD-3). */
	private readonly lugarDeLosItems = (): LugarDeItem => ({ posicion: this.posicion, conservacion: this._feature?.contenedor?.conservacion });

	/** Antes de cambiar la feature: lo que se pudrió hasta ahora fue con la de antes (en otro contenedor, sin el calor de la fogata). */
	private contarLoQueSePudrio(anterior: Entidad | null, nueva: Entidad | null): void {
		if (!anterior?.calor !== !nueva?.calor) {
			revisarAlrededor(this.posicion);
		} else if (anterior?.contenedor || nueva?.contenedor) {
			this._items.forEach((item) => revisar(item));
		}
	}

	/** Los items del tile, de abajo hacia arriba. Para cambiarlos, `agregarItem` y `quitarItem`. */
	public get items(): readonly Item[] {
		return this._items;
	}

	/** El item de arriba de la pila: el último que se agregó. Adentro de un contenedor no se ve: ver `itemVisible`. */
	public get itemDeArriba(): Item | undefined {
		return this._items[this._items.length - 1];
	}

	/**
	 * Los items que se ven (CTN-1 de `specs/archivo/24-contenedores.md`): los del tile o, si su feature es un contenedor (un cofre),
	 * ninguno: están adentro.
	 */
	public get itemsVisibles(): readonly Item[] {
		return this._feature?.contenedor ? [] : this._items;
	}

	/** El item que se ve: el de arriba, salvo adentro de un contenedor. */
	public get itemVisible(): Item | undefined {
		return this._feature?.contenedor ? undefined : this.itemDeArriba;
	}

	/**
	 * Pone el item arriba de la pila de items. Si es apilable y ya hay una pila igual, se junta con ella (que conserva
	 * su id) y esa pila pasa arriba: lo último que se dejó es lo que se ve. Devuelve el item en que quedó.
	 */
	public agregarItem(item: Item): Item {
		// Desde ahora se pudre acá (PUD-1 de `specs/archivo/55-agricultura-y-conservacion.md`).
		ubicar(item, this.lugarDeLosItems);
		const igual = this._items.find((otro) => otro.apilaCon(item));
		let arriba = item;
		if (igual) {
			igual.juntar(item);
			this._items.splice(this._items.indexOf(igual), 1);
			arriba = igual;
		}
		this._items.push(arriba);
		// Un cadáver que se va a levantar (CRR-4 de `specs/archivo/61-criaturas.md`).
		if (this._chunk && arriba.seLevantaEn !== undefined) RegistroDeCaidos.agregar(this);
		this._chunk?.marcarModificado();
		this.actualizarGraficos();
		return arriba;
	}

	/**
	 * Saca esa cantidad del item (por defecto, todo): el item entero o, con menos, una parte separada (un item nuevo; el
	 * resto queda en el tile). Devuelve lo que sacó, o `null` si el item no estaba o la cantidad no es válida.
	 */
	public quitarItem(item: Item, cantidad = item.cantidad): Item | null {
		const indice = this._items.indexOf(item);
		if (indice < 0 || !item.esCantidadValida(cantidad)) return null;
		const parte = item.separar(cantidad);
		if (parte === item) {
			this._items.splice(indice, 1);
			ubicar(item, null);
		}
		this._chunk?.marcarModificado();
		this.actualizarGraficos();
		return parte;
	}

	/**
	 * Saca los items que generó la semilla (las ramas: los de id negativo, ver `ChunkFactory`), no los que puso alguien: lo usan
	 * las fábricas donde ponen una pared, un piso o un mueble.
	 */
	public quitarItemsNaturales(): void {
		this._items.filter(({ idInstancia }) => idInstancia < 0).forEach((item) => this.quitarItem(item));
	}

	/**
	 * Un actor puede entrar: no hay otro actor y el terreno es transitable. Con `actor`, transitable para él (`puedePisar`, TRA-5
	 * de `specs/archivo/36-transitabilidad-por-actor.md`: un nadador, el agua profunda); sin él, sin `INTRANSITABLE`.
	 */
	public estaLibre(actor?: Entidad): boolean {
		if (this._actor) return false;
		const terreno = this.terrenoEfectivo;
		return actor ? puedePisar(actor, terreno) : !terreno?.flags.has('INTRANSITABLE');
	}

	/** El color de fondo: el del terreno efectivo, desplazado `variacionFondo` hacia el de su símbolo. */
	private actualizarFondo(): void {
		const render = this.terrenoEfectivo?.renderComp;
		this.colorFondo = render?.colorFondo
			? mezclarColores(render.colorFondo, render.colorSimbolo, this.variacionFondo)
			: '#000';
	}

	/** Quema a quien está en él: tiene una feature con `QUEMA` (el fuego, la fogata; spec `specs/archivo/16-luz-y-fuego.md`). */
	public quema(): boolean {
		return !!this._feature?.flags.has('QUEMA');
	}

	private registrarModificacion(): void {
		if (Tile.demasiadosModificados) return;
		Tile.modificados.add(this);
		if (Tile.modificados.size > Tile.MAX_MODIFICADOS_REGISTRADOS) {
			Tile.modificados.clear();
			Tile.demasiadosModificados = true;
		}
	}

	/**
	 * Lo que se ve del tile: el actor (no uno oculto); si no hay, el item de arriba (no el de adentro de un cofre); si no, la feature; si
	 * no, el terreno efectivo (la nieve sobre el pasto).
	 */
	private loQueSeVe(): Entidad | Item | null {
		return this.actorVisible ?? this.itemVisible ?? this._feature ?? this.terrenoEfectivo;
	}

	private actualizarGraficos(): void {
		this.registrarModificacion();
		const terreno = this.terrenoEfectivo;
		// El fondo depende únicamente del terreno efectivo: mover actores no lo recalcula, salvo que haya nevado o helado desde la última vez.
		if (terreno !== this._terrenoDibujado) this.actualizarFondo();
		this._terrenoDibujado = terreno;
		const visible = this.loQueSeVe();
		this.simbolo = visible?.renderComp.simbolo ?? '¿';
		this.colorSimbolo = visible === terreno ? this.colorDelTerreno(terreno) : visible.renderComp.colorSimbolo;
	}

	/** El color del símbolo del terreno: el de un piso, atenuado, para que se destaque lo que hay encima (features, items, actores). */
	private colorDelTerreno(terreno: Entidad | null | undefined): string {
		const render = terreno?.renderComp;
		if (!render) return '#fff';
		return terreno.flags.has('PISO') && render.colorFondo
			? atenuarSimbolo(render.colorSimbolo, render.colorFondo)
			: render.colorSimbolo;
	}

	public toString(): string {
		return this.loQueSeVe()?.nombreComp.nombre || "There's nothing here";
	}
}
