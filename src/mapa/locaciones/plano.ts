import { RolDeGrupo } from '../../datos/esquemas/encuentros';
import Actor, { OpcionesDeActor } from '../../entidades/Actor';
import EntidadFactory from '../../entidades/EntidadFactory';
import { IdEntidad } from '../../types/types';
import { contenidoNatural } from '../builder/ChunkFactory';
import Mapa from '../Mapa';
import { obtenerGlobal, obtenerLocal, PosicionGlobal, PosicionLocal } from '../Posicion';
import Tile from '../Tile';
import { botin } from './botin';
import { encuentro, grupo } from './encuentros';
import { darBotin } from './habitantes';

/** Un item que pone una fábrica: el id y, si es una pila, cuántos. */
export type ItemDelPlano = { id: IdEntidad, cantidad?: number };

/** Cómo pone `Plano.encuentro` a los de un grupo. */
export type OpcionesDeEncuentro = {
	dz?: number,
	/** Hasta cuántos tiles de su lugar se busca uno libre. */
	radio?: number,
	aceptar?: (tile: Tile) => boolean,
	rol?: RolDeGrupo,
	/** El lugar de cada uno, por su orden y relativo al punto (si no alcanzan, se repiten). Sin él, todos alrededor del punto. */
	puestos?: readonly (readonly [number, number])[],
};

/**
 * Un ayudante para las fábricas de locaciones (spec `specs/archivo/30-locaciones-procedurales.md`, LOCN-2): todo es relativo al centro de la
 * locación (`dx`, `dy` y, para el subsuelo, `dz`). Respeta LOCG-4: no pone un terreno intransitable donde hay un actor.
 */
export class Plano {

	private readonly origen: PosicionGlobal;

	public constructor(centro: PosicionLocal) {
		this.origen = obtenerGlobal(centro);
	}

	public tile(dx: number, dy: number, dz = 0): Tile {
		const { x, y, z } = this.origen;
		return Mapa.obtenerTile(obtenerLocal({ x: x + dx, y: y + dy, z: z + dz }));
	}

	/** Dónde está el tile, relativo al centro. */
	public relativa(tile: Tile): { dx: number, dy: number, dz: number } {
		const { x, y, z } = obtenerGlobal(tile.posicion);
		return { dx: x - this.origen.x, dy: y - this.origen.y, dz: z - this.origen.z };
	}

	/** La posición de ese tile, como copia. */
	public posicion(dx: number, dy: number, dz = 0): PosicionLocal {
		return { ...this.tile(dx, dy, dz).posicion };
	}

	/**
	 * Le pone ese terreno y devuelve el tile, salvo que sea intransitable y haya un actor: ahí no cambia nada (queda un hueco
	 * en la pared) y devuelve `null`. Un terreno intransitable quita la feature y los items naturales: la vegetación y las ramas
	 * que generó el bioma no quedan sobre una pared.
	 */
	public terreno(dx: number, dy: number, id: IdEntidad, dz = 0): Tile | null {
		const tile = this.tile(dx, dy, dz);
		const terreno = EntidadFactory.obtenerDefinicion(id);
		if (tile.actor && terreno.flags.has('INTRANSITABLE')) return null;
		tile.terreno = terreno;
		if (terreno.flags.has('INTRANSITABLE')) {
			tile.feature = null;
			tile.quitarItemsNaturales();
		}
		return tile;
	}

	/** Le pone esa feature (o ninguna, con `null`), sin las ramas que generó el bioma, y devuelve el tile. */
	public feature(dx: number, dy: number, id: IdEntidad | null, dz = 0): Tile {
		const tile = this.tile(dx, dy, dz);
		tile.feature = id ? EntidadFactory.obtenerDefinicion(id) : null;
		tile.quitarItemsNaturales();
		return tile;
	}

	/** Le agrega los items, en orden, y devuelve el tile. */
	public items(dx: number, dy: number, items: readonly ItemDelPlano[], dz = 0): Tile {
		const tile = this.tile(dx, dy, dz);
		items.forEach(({ id, cantidad }) => tile.agregarItem(EntidadFactory.crearItem(id, cantidad ?? 1)));
		return tile;
	}

	/**
	 * Crea un actor en el tile libre que no quema más cercano a ese (a `radio` tiles o menos) que cumple `aceptar`, o `null` si
	 * no hay ninguno. Lo crea recién cuando tiene tile: `crearEntidad` lo agrega a la cola. `opciones` son las de `crearEntidad` (la
	 * raza y el nombre de un aldeano, ALD-4 de `specs/archivo/32-aldeas-npc-y-comercio.md`).
	 */
	public actor(
		dx: number, dy: number, id: IdEntidad, dz = 0, radio = 6, aceptar: (tile: Tile) => boolean = () => true, opciones: OpcionesDeActor = {}
	): Actor | null {
		const tile = Mapa.buscarTileLibreCercano(this.posicion(dx, dy, dz), radio, (candidato) => !candidato.quema() && aceptar(candidato));
		if (!tile) return null;
		const actor = EntidadFactory.crearEntidad(id, opciones);
		tile.actor = actor;
		return actor;
	}

	/**
	 * Pone los miembros de un `encuentro` de la facción (NVF-1 de `specs/archivo/57-niveles-del-mundo.md`), con el `RNG` en curso: cada uno, con su
	 * botín, en el tile libre más cercano al punto o a su puesto. Devuelve los que tuvieron lugar, en el orden del grupo (el jefe, primero).
	 */
	public encuentro(
		dx: number, dy: number, faccion: string, nivel: number, { rol, ...opciones }: OpcionesDeEncuentro = {}
	): Actor[] {
		return this.ponerMiembros(dx, dy, encuentro(faccion, nivel, undefined, rol), nivel, opciones);
	}

	/**
	 * Lo mismo con el grupo de ese id (`grupo`): el de una locación que tiene el suyo (el capitán del fortín, LPB-1 de
	 * `specs/archivo/62-locaciones-por-nivel.md`).
	 */
	public grupo(dx: number, dy: number, id: string, nivel: number, opciones: Omit<OpcionesDeEncuentro, 'rol'> = {}): Actor[] {
		return this.ponerMiembros(dx, dy, grupo(id, nivel), nivel, opciones);
	}

	private ponerMiembros(
		dx: number, dy: number, ids: readonly IdEntidad[], nivel: number, { dz = 0, radio = 6, aceptar, puestos = [[0, 0]] }: OpcionesDeEncuentro
	): Actor[] {
		return ids.flatMap((id, i) => {
			const [x, y] = puestos[i % puestos.length];
			const actor = this.actor(dx + x, dy + y, id, dz, radio, aceptar);
			return actor ? [darBotin(actor, nivel)] : [];
		});
	}

	/** Pone lo que guarda un contenedor: `cuantos` items de la tabla (NVF-2) y las monedas del nivel. Devuelve el tile. */
	public botin(dx: number, dy: number, tabla: string, nivel: number, cuantos: number, dz = 0): Tile {
		return this.items(dx, dy, [...botin(tabla, nivel, cuantos), ...botin('coins', nivel, 1)], dz);
	}

	/**
	 * Lo intransitable del rectángulo (los dos extremos incluidos) pasa a su piso (`pisoEquivalente`) o, si no tiene, a pasto: así
	 * se puede llegar a la locación y rodearla. No toca lo transitable (el terreno natural sigue).
	 */
	public despejar(x0: number, y0: number, x1: number, y1: number, dz = 0): void {
		for (let dx = x0; dx <= x1; dx++) {
			for (let dy = y0; dy <= y1; dy++) {
				const { terreno } = this.tile(dx, dy, dz);
				if (terreno.flags.has('INTRANSITABLE')) {
					// La referencia de pisoEquivalente ya se validó al cargar los datos.
					this.terreno(dx, dy, (terreno.pisoEquivalente ?? 'grass_floor') as IdEntidad, dz);
				}
			}
		}
	}

	/**
	 * Un cuarto: el borde del rectángulo (los dos extremos incluidos) de `pared` y el interior de `piso`, sin features. Bajo
	 * tierra, la pared solo reemplaza a lo intransitable: no tapa los pisos de otra estructura que llegue hasta ahí.
	 * Devuelve los tiles del interior y los de la pared.
	 */
	public rectangulo(x0: number, y0: number, x1: number, y1: number, pared: IdEntidad, piso: IdEntidad, dz = 0): { pisos: Tile[], paredes: Tile[] } {
		const pisos: Tile[] = [];
		const paredes: Tile[] = [];
		for (let dx = x0; dx <= x1; dx++) {
			for (let dy = y0; dy <= y1; dy++) {
				const borde = dx === x0 || dx === x1 || dy === y0 || dy === y1;
				if (!borde) {
					pisos.push(this.piso(dx, dy, piso, dz));
					continue;
				}
				const tile = this.tile(dx, dy, dz);
				if (dz > 0 && !this.seTapa(tile)) continue;
				if (this.terreno(dx, dy, pared, dz)) paredes.push(tile);
			}
		}
		return { pisos, paredes };
	}

	/**
	 * Bajo tierra, una pared en ese tile, solo si es intransitable: así no tapa los pisos de otra estructura que llegue hasta ahí ni los
	 * que ya excavó la fábrica.
	 */
	public pared(dx: number, dy: number, pared: IdEntidad, dz: number): void {
		if (this.seTapa(this.tile(dx, dy, dz))) this.terreno(dx, dy, pared, dz);
	}

	/**
	 * Si una pared bajo tierra puede ir en ese tile: es intransitable o, en el subsuelo profundo, donde el bioma ya tiene pisos (SUB-2 de
	 * `specs/archivo/63-subsuelo-profundo.md`), sigue como lo generó la semilla.
	 */
	private seTapa({ terreno, posicion }: Tile): boolean {
		return terreno.flags.has('INTRANSITABLE') || (posicion.cz > 1 && terreno === contenidoNatural(posicion).terreno);
	}

	/**
	 * Un pasillo de `piso` por esos tiles, en orden, con `pared` alrededor (LPC-2 de `specs/archivo/62-locaciones-por-nivel.md`): sin ella
	 * se podría cavar para salteárselo. Primero pone las paredes, así una vuelta del pasillo no las tapa.
	 */
	public pasillo(tiles: readonly (readonly [number, number])[], piso: IdEntidad, pared: IdEntidad, dz: number): Tile[] {
		tiles.forEach(([dx, dy]) => {
			for (let x = dx - 1; x <= dx + 1; x++) {
				for (let y = dy - 1; y <= dy + 1; y++) this.pared(x, y, pared, dz);
			}
		});
		return tiles.map(([dx, dy]) => this.piso(dx, dy, piso, dz));
	}

	/** Un piso sin feature. */
	public piso(dx: number, dy: number, piso: IdEntidad, dz = 0): Tile {
		this.terreno(dx, dy, piso, dz);
		return this.feature(dx, dy, null, dz);
	}

}
