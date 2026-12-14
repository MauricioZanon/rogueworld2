import { crearChunk } from './builder/ChunkFactory';
import Chunk, { TAMAÑO_CHUNK } from './Chunk';
import { FuentesDeLuz } from './fuentesDeLuz';
import { RegistroDeFuegos } from './registroDeFuegos';
import { RegistroDeFauna } from './registroDeFauna';
import { RegionesConstruidas } from './regionesConstruidas';
import { Direccion, NORTE, OESTE, ESTE, SUR, NOROESTE, NORESTE, SUDESTE, SUDOESTE } from './Direcciones';
import { toString, aplicarDireccion, ChunkPos, modificarTx, modificarTy, obtenerGlobal, obtenerLocal, PosicionLocal } from './Posicion';
import Tile from './Tile';
import type Entidad from '../entidades/Entidad';

export default class Mapa {
	private static readonly mapas = new Map<string, Chunk>();

	public static obtenerChunk (posicion: ChunkPos): Chunk {
		let chunk: Chunk = this.mapas.get(toString(posicion));
		if (!chunk) {
			chunk = crearChunk(posicion);
			this.mapas.set(toString(posicion), chunk);
		}
		return chunk;
	}

	/** Si el chunk de la posición ya se generó (sin generarlo). */
	public static existeChunk (posicion: ChunkPos): boolean {
		return this.mapas.has(toString(posicion));
	}

	/**
	 * Todos los chunks generados hasta ahora, en el orden en que se crearon.
	 * Hoy solo lo usan los tests (para comparar mundos generados con la misma semilla).
	 */
	public static obtenerChunksGenerados (): Chunk[] {
		return Array.from(this.mapas.values());
	}

	/** Descarta todo el mundo generado: los chunks se vuelven a crear al pedirlos. */
	public static reiniciar (): void {
		this.mapas.clear();
		// Las fuentes de luz, los fuegos, la fauna y las locaciones son de los tiles que se descartan.
		FuentesDeLuz.reiniciar();
		RegistroDeFuegos.reiniciar();
		RegistroDeFauna.reiniciar();
		RegionesConstruidas.reiniciar();
	}

	public static obtenerTile (posicion: PosicionLocal, direccion?: Direccion): Tile {
		if (direccion) {
			posicion = aplicarDireccion(posicion, direccion);
		}
		return this.obtenerChunk(posicion).obtenerTile(posicion);
	}

	/**
	 * El tile libre (`Tile.estaLibre`) más cercano a la posición, en el mismo nivel, buscando en anillos cada vez
	 * más grandes (distancia de Chebyshev), que además cumpla `aceptar` (por defecto, cualquiera). Con `para`, libre para ese
	 * actor (`estaLibre(para)`: un pez, en el agua). Devuelve `null` si no hay ninguno a `radioMaximo` tiles o menos.
	 */
	public static buscarTileLibreCercano (posicion: PosicionLocal, radioMaximo = TAMAÑO_CHUNK, aceptar: (tile: Tile) => boolean = () => true, para?: Entidad): Tile | null {
		const centro = obtenerGlobal(posicion);
		for (let radio = 0; radio <= radioMaximo; radio++) {
			for (let dx = -radio; dx <= radio; dx++) {
				for (let dy = -radio; dy <= radio; dy++) {
					// Solo el borde del anillo: el interior ya se revisó con radios menores.
					if (Math.max(Math.abs(dx), Math.abs(dy)) !== radio) continue;
					const tile = this.obtenerTile(obtenerLocal({ x: centro.x + dx, y: centro.y + dy, z: centro.z }));
					if (tile.estaLibre(para) && aceptar(tile)) return tile;
				}
			}
		}
		return null;
	}

	public static obtenerTilesAdyacentesOrtogonales (posicion: PosicionLocal): Tile[] {
		return [
			this.obtenerTile(posicion, NORTE),
			this.obtenerTile(posicion, OESTE),
			this.obtenerTile(posicion, ESTE),
			this.obtenerTile(posicion, SUR),
		];
	}

	public static obtenerTilesAdyacentesDiagonales (posicion: PosicionLocal): Tile[] {
		return [
			this.obtenerTile(posicion, NOROESTE),
			this.obtenerTile(posicion, SUDOESTE),
			this.obtenerTile(posicion, NORESTE),
			this.obtenerTile(posicion, SUDESTE),
		];
	}

	public static obtenerTilesAdyacentes (posicion: PosicionLocal): Tile[] {
		return [
			...this.obtenerTilesAdyacentesOrtogonales(posicion),
			...this.obtenerTilesAdyacentesDiagonales(posicion),
		];
	}

	// TODO refactor
	public static obtenerAreaCuadrada (posicionInicial: PosicionLocal, alto: number, ancho: number, centrado = false): Tile[][] {
		const resultado: Tile[][] = [];
		const copiaPos = { ...posicionInicial };
		if(centrado) {
			modificarTx(copiaPos, -Math.floor(ancho/2));
			modificarTy(copiaPos, -Math.floor(alto/2));
		}
		const auxPos = {...copiaPos};
		for (let i = 0; i < ancho; i++) {
			resultado[i] = [];
			for (let j = 0; j < alto; j++) {
				resultado[i][j] = this.obtenerTile(auxPos);
				modificarTy(auxPos, 1);
			}
			modificarTx(auxPos, 1);
			auxPos.cy = copiaPos.cy;
			auxPos.ty = copiaPos.ty;
		}
		return resultado;
	}
}
