import Entidad from '../entidades/Entidad';
import { Tipo } from '../entidades/Tipos';
import { PosicionLocal } from './Posicion';

export default class Tile {
	/** Aumenta cada vez que cambia el contenido de cualquier tile: la pantalla solo se redibuja si cambió. */
	public static version = 0;

	/** Inmutable: al crear el tile se congela una copia de la posición recibida. */
	public readonly posicion: Readonly<PosicionLocal>;
	private _terreno?: Entidad = null;
	private _feature?: Entidad = null;
	private _actor: Entidad = null;

	public simbolo: string;
	public colorSimbolo: string;
	public colorFondo: string;

	public constructor(posicion: PosicionLocal) {
		this.posicion = Object.freeze({ ...posicion });
	}

	public get actor(): Entidad {
		return this._actor;
	}

	public set actor(actor: Entidad) {
		if (!actor) {
			this._actor = null;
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

	private actualizarGraficos(): void {
		Tile.version++;
		this.simbolo = (this._actor ?? this._feature ?? this._terreno)?.renderComp.simbolo ?? '¿';
		this.colorSimbolo = (this._actor ?? this._feature ?? this._terreno)?.renderComp.colorSimbolo ?? '#fff';
		this.colorFondo = this._terreno?.renderComp.colorFondo ?? '#000';
	}

	public toString(): string {
		return (this._actor ?? this._feature ?? this._terreno)?.nombreComp.nombre || "There's nothing here";
	}
}
