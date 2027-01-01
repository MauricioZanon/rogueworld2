import { contenidoNatural, crearChunk } from './builder/ChunkFactory';
import Chunk, { TAMAÑO_CHUNK } from './Chunk';
import { avisarQueSeCargo, chunksCargados, marcarCambioDeTerreno } from './chunksCargados';
import { ChunksDescargados } from './chunksDescargados';
import { FuentesDeLuz } from './fuentesDeLuz';
import { restaurarChunk, serializarChunk, terrenoGuardado } from './serializacionMapa';
import { RegistroDeFuegos } from './registroDeFuegos';
import { RegistroDeFauna } from './registroDeFauna';
import { RegistroDePesca } from './pesca/registroDePesca';
import { RegistroDeCaidos } from './registroDeCaidos';
import { RegistroDeRebrotes } from './registroDeRebrotes';
import { rebrotarChunk } from './rebrotes';
import { claveDelInvierno, terrenoEfectivoEn } from './invierno';
import { RegionesConstruidas } from './regionesConstruidas';
import { Direccion, NORTE, OESTE, ESTE, SUR, NOROESTE, NORESTE, SUDESTE, SUDOESTE } from './Direcciones';
import { toString, aplicarDireccion, ChunkPos, modificarTx, modificarTy, obtenerGlobal, obtenerLocal, PosicionLocal } from './Posicion';
import Tile from './Tile';
import type Entidad from '../entidades/Entidad';
import { puedePisar } from '../entidades/transitabilidad';

export default class Mapa {
	/**
	 * A cuántos chunks del chunk del jugador (Chebyshev, en su nivel) se mantienen cargados (PLD-2 de
	 * `specs/archivo/52-partidas-largas.md`). Más que el radio de simulación del `EventManager` (2): un actor activo nunca está en
	 * un chunk descargado.
	 */
	public static readonly RADIO_DE_CARGA = 4;
	/** Cuántos chunks descarga, como mucho, cada llamada a `descargarLejanos`: para no trabar un frame. */
	public static readonly CHUNKS_POR_DESCARGA = 4;

	private static readonly mapas = chunksCargados;
	/**
	 * Los actores que estaban en los tiles de un chunk al descargarlo (los dormidos, que no se mueven), por su clave: vuelven a
	 * sus tiles cuando el chunk se vuelve a generar. No se guardan acá: el guardado los tiene por el `EventManager`.
	 */
	private static readonly actoresFuera = new Map<string, Entidad[]>();
	/** La clave del invierno con que se redibujaron los chunks cargados por última vez (ver `refrescarInvierno`). */
	private static claveDelInvierno: string | null = null;

	/**
	 * El chunk de la posición. Si no está cargado, lo genera desde la semilla y le aplica la diferencia que tenía al
	 * descargarse (PLD-3), que deja de estar en `ChunksDescargados`, y vuelve a poner en sus tiles a los actores que
	 * tenía.
	 */
	public static obtenerChunk (posicion: ChunkPos): Chunk {
		const clave = toString(posicion);
		let chunk: Chunk = this.mapas.get(clave);
		if (!chunk) {
			chunk = crearChunk(posicion);
			this.mapas.set(clave, chunk);
			const diferencia = ChunksDescargados.tomar(posicion);
			if (diferencia) {
				restaurarChunk(chunk, diferencia);
				// Lo que creció mientras no estaba cargado (RNR-4 de `specs/archivo/53-renovacion-del-mundo.md`).
				rebrotarChunk(chunk);
			}
			const actores = this.actoresFuera.get(clave);
			if (actores) {
				this.actoresFuera.delete(clave);
				actores.forEach((actor) => {
					chunk.obtenerTile(actor.posicion).actor = actor;
				});
			}
			marcarCambioDeTerreno();
			if (diferencia || actores) avisarQueSeCargo(chunk);
		}
		return chunk;
	}

	/** Si el chunk de la posición está cargado (sin generarlo). Uno descargado no lo está. */
	public static existeChunk (posicion: ChunkPos): boolean {
		return this.mapas.has(toString(posicion));
	}

	/**
	 * Todos los chunks cargados, en el orden en que se crearon. Los usan el guardado (los modificados) y los tests.
	 */
	public static obtenerChunksGenerados (): Chunk[] {
		return Array.from(this.mapas.values());
	}

	/** Cuántos chunks del nivel están cargados (los presupuestos de PLP-2). */
	public static cantidadDeChunksCargados (cz?: number): number {
		if (cz === undefined) return this.mapas.size;
		let cantidad = 0;
		this.mapas.forEach((chunk) => {
			if (chunk.posicion.cz === cz) cantidad++;
		});
		return cantidad;
	}

	/**
	 * Pone al actor en el tile de su posición si el chunk está cargado; si no, lo deja anotado para cuando se genere, sin
	 * generarlo: así cargar una partida no genera los chunks de todos los dormidos. Lanza un error si el tile (o el lugar
	 * anotado) ya tiene otro actor.
	 */
	public static ubicarSinCargar (actor: Entidad, posicion: PosicionLocal): void {
		if (this.existeChunk(posicion)) {
			this.obtenerTile(posicion).actor = actor;
			return;
		}
		const clave = toString(posicion);
		const lista = this.actoresFuera.get(clave) ?? [];
		const ocupante = lista.find((otro) => otro.posicion.tx === posicion.tx && otro.posicion.ty === posicion.ty);
		if (ocupante) {
			throw new Error(`El tile ${ JSON.stringify(posicion) } está ocupado por ${ ocupante.nombreComp?.nombre }: no se puede colocar a ${ actor.nombreComp?.nombre }`);
		}
		actor.posicion = { ...posicion };
		lista.push(actor);
		this.actoresFuera.set(clave, lista);
	}

	/** Saca al actor del tile en que está, sin cargar su chunk: si está descargado, ya no vuelve a su tile al generarlo. */
	public static sacarSinCargar (actor: Entidad): void {
		if (this.existeChunk(actor.posicion)) {
			const tile = this.obtenerTile(actor.posicion);
			if (tile.actor === actor) tile.actor = null;
			return;
		}
		const clave = toString(actor.posicion);
		const quedan = (this.actoresFuera.get(clave) ?? []).filter((otro) => otro !== actor);
		if (quedan.length) {
			this.actoresFuera.set(clave, quedan);
		} else {
			this.actoresFuera.delete(clave);
		}
	}

	/**
	 * Descarga los chunks lejanos (PLD-2): los de otro nivel y los que están a más de `RADIO_DE_CARGA` chunks de `centro`, los
	 * más lejanos primero y como mucho `CHUNKS_POR_DESCARGA`. Un chunk modificado deja su diferencia en `ChunksDescargados`;
	 * uno sin modificar solo se borra. Los actores de sus tiles quedan anotados para volver al generarlo. No descarga uno
	 * donde arde un fuego que se propaga (su estado es de los tiles). Devuelve cuántos descargó.
	 */
	public static descargarLejanos (centro: ChunkPos): number {
		const conFuego = new Set<string>();
		RegistroDeFuegos.obtener().forEach((_fuego, tile) => conFuego.add(toString(tile.posicion)));
		const distancia = ({ cx, cy, cz }: ChunkPos): number => (
			cz !== centro.cz ? Infinity : Math.max(Math.abs(cx - centro.cx), Math.abs(cy - centro.cy))
		);
		const lejanos: { clave: string, chunk: Chunk, distancia: number }[] = [];
		this.mapas.forEach((chunk, clave) => {
			const lejos = distancia(chunk.posicion);
			if (lejos > this.RADIO_DE_CARGA && !conFuego.has(clave)) lejanos.push({ clave, chunk, distancia: lejos });
		});
		// A igual distancia, los que se cargaron antes: el orden no depende de nada más.
		lejanos.sort((a, b) => b.distancia - a.distancia);
		const descargados = lejanos.slice(0, this.CHUNKS_POR_DESCARGA);
		descargados.forEach(({ clave, chunk }) => this.descargar(clave, chunk));
		return descargados.length;
	}

	private static descargar (clave: string, chunk: Chunk): void {
		if (chunk.modificado) {
			const diferencia = serializarChunk(chunk);
			if (diferencia.tiles.length) ChunksDescargados.guardar(diferencia);
		}
		const actores = chunk.obtenerTiles().map((tile) => tile.actor).filter((actor): actor is Entidad => !!actor);
		if (actores.length) this.actoresFuera.set(clave, actores);
		FuentesDeLuz.olvidarChunk(chunk.posicion);
		RegistroDeRebrotes.olvidarChunk(chunk.posicion);
		RegistroDeCaidos.olvidarChunk(chunk.posicion);
		this.mapas.delete(clave);
		marcarCambioDeTerreno();
	}

	/**
	 * El terreno de la posición sin cargar su chunk (PLD-4): el del tile si está cargado; si no, el que genera la semilla o el
	 * de la diferencia guardada. No crea tiles ni consume números aleatorios.
	 */
	public static terrenoSinCargar (posicion: PosicionLocal): Entidad {
		const chunk = this.mapas.get(toString(posicion));
		if (chunk) return chunk.obtenerTile(posicion).terreno;
		return terrenoGuardado(ChunksDescargados.tileEn(posicion, posicion.tx, posicion.ty)) ?? contenidoNatural(posicion).terreno;
	}

	/** El terreno efectivo de la posición sin cargar su chunk (RNI-2 de `specs/archivo/53-renovacion-del-mundo.md`): el lago helado. */
	public static terrenoEfectivoSinCargar (posicion: PosicionLocal): Entidad {
		const chunk = this.mapas.get(toString(posicion));
		if (chunk) return chunk.obtenerTile(posicion).terrenoEfectivo;
		return terrenoEfectivoEn(this.terrenoSinCargar(posicion), posicion);
	}

	/**
	 * Si se puede pisar la posición sin cargar su chunk (PLD-4): para el actor (`puedePisar`) o, sin él, si su terreno efectivo no es
	 * `INTRANSITABLE`. Mira solo el terreno, como el A*.
	 */
	public static esTransitableSinCargar (posicion: PosicionLocal, actor?: Entidad): boolean {
		const terreno = this.terrenoEfectivoSinCargar(posicion);
		return actor ? puedePisar(actor, terreno) : !terreno.flags.has('INTRANSITABLE');
	}

	/**
	 * Redibuja los tiles cargados cuyo terreno efectivo cambió (nevó, se heló o se derritió: RNI-3 de
	 * `specs/archivo/53-renovacion-del-mundo.md`), si cambió el día desde la última vez. Lo llama el `EventManager` cada hora de juego.
	 */
	public static refrescarInvierno (): void {
		const clave = claveDelInvierno();
		if (clave === this.claveDelInvierno) return;
		this.claveDelInvierno = clave;
		this.mapas.forEach((chunk) => chunk.obtenerTiles().forEach((tile) => tile.refrescarInvierno()));
	}

	/** Descarta todo el mundo generado: los chunks se vuelven a crear al pedirlos. */
	public static reiniciar (): void {
		this.mapas.clear();
		marcarCambioDeTerreno();
		this.actoresFuera.clear();
		this.claveDelInvierno = null;
		ChunksDescargados.reiniciar();
		// Las fuentes de luz, los fuegos, la fauna y las locaciones son de los tiles que se descartan.
		FuentesDeLuz.reiniciar();
		RegistroDeFuegos.reiniciar();
		RegistroDeFauna.reiniciar();
		RegistroDePesca.reiniciar();
		RegistroDeRebrotes.reiniciar();
		RegistroDeCaidos.reiniciar();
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
