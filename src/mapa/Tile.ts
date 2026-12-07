import Entidad from '../entidades/Entidad';
import { Tipo } from '../entidades/Tipos';
import { mezclarColores, VARIACION_MAXIMA_FONDO } from '../utils/colores/colores';
import RNG from '../utils/RNG/RNG';
import { obtenerGlobal, PosicionLocal } from './Posicion';

/** Los tiles cuyo contenido cambió desde la última vez que se pidieron, o `todos` si fueron demasiados para guardarlos. */
export type CambiosDeTiles = { todos: boolean; tiles: Set<Tile> };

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
	private _actor: Entidad = null;

	public simbolo: string;
	public colorSimbolo: string;
	public colorFondo = '#000';

	public constructor(posicion: PosicionLocal) {
		this.posicion = Object.freeze({ ...posicion });
		const { x, y, z } = obtenerGlobal(this.posicion);
		this.variacionFondo = RNG.getAleatorioDePosicion(x, y, z) * VARIACION_MAXIMA_FONDO;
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
		} else {
			console.log(actor);
			throw new Error('Se intentó colocar una entidad no actor en el slot de actor ' + actor.nombreComp.nombre);
		}
		this.actualizarGraficos();
	}

	public get terreno(): Entidad {
		return this._terreno;
	}

	public set terreno(terreno: Entidad) {
		if (!terreno) {
			this._terreno = null;
		} else if (terreno.tipo === Tipo.TERRENO) {
			this._terreno = terreno;
		} else {
			console.log(terreno);
			throw new Error('Se intentó colocar una entidad no terreno en el slot de terreno ' + terreno.nombreComp.nombre);
		}
		// Solo acá: el fondo depende únicamente del terreno, y mover actores no debería recalcularlo.
		const render = this._terreno?.renderComp;
		this.colorFondo = render?.colorFondo
			? mezclarColores(render.colorFondo, render.colorSimbolo, this.variacionFondo)
			: '#000';
		this.actualizarGraficos();
	}

	public get feature(): Entidad {
		return this._feature;
	}

	public set feature(feature: Entidad) {
		if (!feature) {
			this._feature = null;
		} else if (feature.tipo === Tipo.FEATURE) {
			this._feature = feature;
		} else {
			console.log(feature);
			throw new Error('Se intentó colocar una entidad no feature en el slot de feature ' + feature.nombreComp.nombre);
		}
		this.actualizarGraficos();
	}

	/** Un actor puede entrar: el terreno es transitable y no hay otro actor. */
	public estaLibre(): boolean {
		return !this._actor && !this._terreno?.flags.has('INTRANSITABLE');
	}

	private registrarModificacion(): void {
		if (Tile.demasiadosModificados) return;
		Tile.modificados.add(this);
		if (Tile.modificados.size > Tile.MAX_MODIFICADOS_REGISTRADOS) {
			Tile.modificados.clear();
			Tile.demasiadosModificados = true;
		}
	}

	private actualizarGraficos(): void {
		this.registrarModificacion();
		this.simbolo = (this._actor ?? this._feature ?? this._terreno)?.renderComp.simbolo ?? '¿';
		this.colorSimbolo = (this._actor ?? this._feature ?? this._terreno)?.renderComp.colorSimbolo ?? '#fff';
	}

	public toString(): string {
		return (this._actor ?? this._feature ?? this._terreno)?.nombreComp.nombre || "There's nothing here";
	}
}
