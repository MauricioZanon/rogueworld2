import Mapa from '../Mapa';
import { PosicionLocal } from '../Posicion';
import Tile from '../Tile';
import EntidadFactory from '../../entidades/EntidadFactory';
import { Direccion, NORTE, SUR, OESTE, ESTE } from '../Direcciones';
import { TamañoCueva } from './TamañoCueva';
import Excavador, { excavar } from './Excavador';
import ExcavadorPasillos from './ExcavadorPasillos';
import ExcavadorHabitaciones from './ExcavadorHabitaciones';

import RNG from '../../utils/RNG/RNG';
import { IdEntidad } from '../../types/types';

/** Los goblins de una cueva de nivel 1 (spec `specs/archivo/locaciones-procedurales.md`, LOCF-1): las preferencias pueden pedir otra cantidad. */
export const CANTIDAD_GOBLINS = 20;
/** Las fogatas de la cueva (LUZI-8 de `specs/archivo/luz-y-fuego.md`): repartidas entre los tiles libres, sin azar. */
export const CANTIDAD_FOGATAS = 6;
/** Los barriles de la cueva (CTX-5 de `specs/archivo/contenedores.md`): repartidos como las fogatas, con provisiones. */
export const CANTIDAD_BARRILES = 4;
/** Lo que hay en cada barril, por su orden: se alternan. */
const CONTENIDO_DE_LOS_BARRILES: { id: IdEntidad; cantidad: number }[][] = [
	[{ id: 'pan', cantidad: 1 }, { id: 'baya', cantidad: 6 }],
	[{ id: 'flecha', cantidad: 10 }],
];

export default class CuevaFactory {
	/** El derrumbe que tapa un pasillo sin salida, o `null` si no encontró dónde ponerlo. */
	public derrumbe: Tile | null = null;
	/** Donde está la pata de cabra: el fondo del pasillo, detrás del derrumbe. */
	public pataDeCabra: Tile | null = null;
	/** Los tiles de los barriles (CTX-5 de `specs/archivo/contenedores.md`). */
	public barriles: Tile[] = [];

	public crearCueva (preferencias: PreferenciasCuevaConPasillos): void {
		const tilesExcavados: Set<Tile> = new Set<Tile>();
		const inicioDeLaCueva = this.excavarEntrada(preferencias.posicionInicial);
		this.excavarCueva(inicioDeLaCueva, preferencias, tilesExcavados);
		this.crearActores(tilesExcavados, preferencias.goblins ?? CANTIDAD_GOBLINS);
		this.encenderFogatas(tilesExcavados);
		this.ponerBarriles(tilesExcavados);
		this.taparUnPasillo(Mapa.obtenerTile(inicioDeLaCueva), tilesExcavados);
	}

	/**
	 * Un derrumbe que tapa un pasillo sin salida (BARI-5 de `specs/archivo/cerraduras-y-barreras.md`), con la pata de cabra en el
	 * fondo: el último tile sin salida (con un solo vecino transitable) que se excavó, cuyo vecino, al taparse, no deja
	 * aislado nada más. Ninguno de los dos tiene un actor ni una feature. Si no hay ninguno así, excava un pasillo corto en
	 * la pared (`excavarUnPasilloTapado`). Va al final; sin azar.
	 */
	private taparUnPasillo (subida: Tile, tilesExcavados: Set<Tile>): void {
		const tiles = Array.from(tilesExcavados);
		for (let i = tiles.length - 1; i >= 0; i--) {
			const fondo = tiles[i];
			if (fondo === subida || !transitable(fondo) || fondo.actor || fondo.feature) continue;
			const vecinos = Mapa.obtenerTilesAdyacentes(fondo.posicion).filter(transitable);
			if (vecinos.length !== 1) continue;
			const [paso] = vecinos;
			if (paso === subida || paso.actor || paso.feature || !this.sigueConectada(subida, tilesExcavados, paso, fondo)) continue;
			this.tapar(paso, fondo);
			return;
		}
		this.excavarUnPasilloTapado(subida, tiles);
	}

	/**
	 * Un pasillo de dos tiles desde un piso libre de la cueva hacia la pared (el último que se excavó con lugar): el
	 * primero, el derrumbe; el segundo, el fondo, rodeado de pared salvo por el derrumbe.
	 */
	private excavarUnPasilloTapado (subida: Tile, tiles: Tile[]): void {
		for (let i = tiles.length - 1; i >= 0; i--) {
			const desde = tiles[i];
			if (desde === subida || !transitable(desde)) continue;
			for (const direccion of [NORTE, ESTE, SUR, OESTE]) {
				const paso = Mapa.obtenerTile(desde.posicion, direccion);
				const fondo = Mapa.obtenerTile(paso.posicion, direccion);
				if (transitable(paso) || transitable(fondo) || !fondo.terreno.pisoEquivalente) continue;
				const encerrado = Mapa.obtenerTilesAdyacentes(fondo.posicion).every((vecino) => vecino === paso || !transitable(vecino));
				if (!encerrado) continue;
				excavar(fondo);
				this.tapar(paso, fondo);
				return;
			}
		}
	}

	private tapar (paso: Tile, fondo: Tile): void {
		paso.terreno = EntidadFactory.obtenerDefinicion('derrumbe');
		fondo.agregarItem(EntidadFactory.crearItem('pata_de_cabra'));
		// Con un patrón que enseña la armadura de cuero (APC-4 de `specs/archivo/aprender-recetas.md`).
		fondo.agregarItem(EntidadFactory.crearItem('patron_armadura_cuero'));
		this.derrumbe = paso;
		this.pataDeCabra = fondo;
	}

	/** Si, con `tapado` intransitable, desde la subida se llega a todos los tiles transitables excavados salvo `fondo`. */
	private sigueConectada (subida: Tile, tilesExcavados: Set<Tile>, tapado: Tile, fondo: Tile): boolean {
		const vistos = new Set<Tile>([subida]);
		const pendientes = [subida];
		while (pendientes.length) {
			Mapa.obtenerTilesAdyacentes(pendientes.pop().posicion).forEach((vecino) => {
				if (vistos.has(vecino) || vecino === tapado || vecino.terreno.flags.has('INTRANSITABLE')) return;
				vistos.add(vecino);
				pendientes.push(vecino);
			});
		}
		return Array.from(tilesExcavados).every((tile) => tile === tapado || tile === fondo || tile.terreno.flags.has('INTRANSITABLE') || vistos.has(tile));
	}

	/**
	 * Pone las fogatas en tiles libres y sin feature, repartidos en el orden en que se excavaron: por el orden y no por
	 * azar, así la cueva consume los mismos números del `RNG` que antes. Van después de los goblins (no los pisan).
	 */
	private encenderFogatas (tilesExcavados: Set<Tile>): void {
		const candidatos = Array.from(tilesExcavados).filter((tile) => tile.estaLibre() && !tile.feature);
		for (let i = 0; i < CANTIDAD_FOGATAS && candidatos.length; i++) {
			const tile = candidatos[Math.floor((i + 0.5) * candidatos.length / CANTIDAD_FOGATAS)];
			tile.feature = EntidadFactory.obtenerDefinicion('fogata');
		}
	}

	/**
	 * Pone los barriles (CTX-5 de `specs/archivo/contenedores.md`) en tiles libres, sin feature ni items, repartidos por su orden
	 * entre los que quedaron después de las fogatas: sin azar. Cada uno con su contenido.
	 */
	private ponerBarriles (tilesExcavados: Set<Tile>): void {
		const candidatos = Array.from(tilesExcavados).filter((tile) => tile.estaLibre() && !tile.feature && !tile.items.length);
		for (let i = 0; i < CANTIDAD_BARRILES && candidatos.length; i++) {
			const tile = candidatos[Math.floor((i + 0.25) * candidatos.length / CANTIDAD_BARRILES)];
			if (tile.feature) continue;
			tile.feature = EntidadFactory.obtenerDefinicion('barril');
			CONTENIDO_DE_LOS_BARRILES[i % CONTENIDO_DE_LOS_BARRILES.length]
				.forEach(({ id, cantidad }) => tile.agregarItem(EntidadFactory.crearItem(id, cantidad)));
			this.barriles.push(tile);
		}
	}

	/** Pone la escalera de bajada en la entrada y la de subida debajo, y devuelve la posición de esta última. No modifica la entrada. */
	private excavarEntrada (posicionEntrada: PosicionLocal): PosicionLocal {
		const bajada: Tile = Mapa.obtenerTile(posicionEntrada);
		bajada.feature = EntidadFactory.obtenerDefinicion('escalera_bajada');

		const debajo: PosicionLocal = { ...posicionEntrada, cz: posicionEntrada.cz + 1 };
		const subida: Tile = Mapa.obtenerTile(debajo);
		subida.feature = EntidadFactory.obtenerDefinicion('escalera_subida');
		excavar(subida);
		return debajo;
	}

	/**
	 * Un excavador de pasillos avanza hasta completar el tamaño de la cueva y, cada tanto, abre una zona de habitaciones: seis
	 * excavadores que salen de donde está. Los de la zona anterior se descartan a propósito: un excavador de habitaciones no
	 * termina nunca, así que lo que limita el tamaño de cada zona es que la reemplace la siguiente.
	 */
	private excavarCueva (posicionInicial: PosicionLocal, preferencias: PreferenciasCuevaConPasillos, tilesExcavados: Set<Tile>): void {
		const direccionInicial: Direccion = preferencias.direccionInicial || RNG.getElementoRandom([NORTE, ESTE, SUR, OESTE]);
		const { tamaño } = preferencias;
		let excavadores: Excavador[] = [new ExcavadorPasillos(posicionInicial, direccionInicial, preferencias)];

		let turnosDesdeUltimoExcavadorNuevo = 0;
		while (tilesExcavados.size < tamaño) {
			excavadores.forEach((excavador) => {
				tilesExcavados.add(excavador.avanzar());
				if (excavador instanceof ExcavadorPasillos) {
					turnosDesdeUltimoExcavadorNuevo++;
					if (turnosDesdeUltimoExcavadorNuevo > 25 && RNG.getRandom() > 0.9) {
						excavadores = [excavador, ...this.crearNuevosExcavadores(excavador.posicion, preferencias)];
						turnosDesdeUltimoExcavadorNuevo = 0;
					}
				}
			});
		}
	}

	private crearNuevosExcavadores (posicion: PosicionLocal, preferencias: PreferenciasCuevaConPasillos): Excavador[] {
		return [new ExcavadorHabitaciones(posicion, preferencias),
			new ExcavadorHabitaciones(posicion, preferencias),
			new ExcavadorHabitaciones(posicion, preferencias),
			new ExcavadorHabitaciones(posicion, preferencias),
			new ExcavadorHabitaciones(posicion, preferencias),
			new ExcavadorHabitaciones(posicion, preferencias)];
	}

	/**
	 * Ubica goblins en tiles libres distintos. Cada goblin se crea recién cuando ya tiene tile:
	 * `crearEntidad` lo agrega a la cola de turnos, y uno que no quedara en el mapa actuaría como "fantasma".
	 */
	private crearActores (tilesExcavados: Set<Tile>, cantidad: number): void {
		const tilesLibres: Tile[] = Array.from(tilesExcavados).filter((tile) => tile.estaLibre());
		for (let i = 0; i < cantidad && tilesLibres.length; i++) {
			const [tile] = tilesLibres.splice(RNG.getRandomHasta(tilesLibres.length), 1);
			tile.actor = EntidadFactory.crearEntidad(goblinNumero(i));
		}
	}
}

function transitable (tile: Tile): boolean {
	return !tile.terreno.flags.has('INTRANSITABLE');
}

/**
 * Qué goblin va en el lugar `i` (IAD-4 de `specs/archivo/ia-ampliada.md`): uno de cada diez es chamán y uno de cada cinco, arquero.
 * Por el orden y no por azar: la cueva consume los mismos números del `RNG` que antes.
 */
function goblinNumero(i: number): 'goblin' | 'goblin_arquero' | 'goblin_chaman' {
	if (i % 10 === 9) return 'goblin_chaman';
	if (i % 5 === 3) return 'goblin_arquero';
	return 'goblin';
}

type PreferenciasCueva = {
    tamaño: TamañoCueva,
    posicionInicial: PosicionLocal;
};

export type PreferenciasCuevaConPasillos = PreferenciasCueva & {
    chanceDeRotar?: 0.05 | 0.1 | 0.15 | 0.2 | 0.25 | 0.3,
    largoMinimo?: number,
    largoMaximo?: number,
    direccionInicial?: Direccion;
    /** Cuántos goblins: por defecto, `CANTIDAD_GOBLINS`. */
    goblins?: number;
};
