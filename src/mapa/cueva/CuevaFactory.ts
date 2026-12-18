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
import { armarEstructura, Estructura } from '../locaciones/estructura';

/**
 * Una cueva excavada bajo su entrada, con las escaleras y un derrumbe que tapa un pasillo. Quién vive ahí y lo que tienen sale de los
 * datos (`cave` y sus variantes en `locaciones.json`; spec `specs/archivo/47-variantes-de-locaciones.md`, VARD-0).
 */
export default class CuevaFactory {
	/** El derrumbe que tapa un pasillo sin salida, o `null` si no encontró dónde ponerlo. */
	public derrumbe: Tile | null = null;
	/** Donde está la pata de cabra: el fondo del pasillo, detrás del derrumbe. */
	public pataDeCabra: Tile | null = null;
	private subida: Tile;
	private readonly tilesExcavados = new Set<Tile>();

	public crearCueva (preferencias: PreferenciasCuevaConPasillos): void {
		const inicioDeLaCueva = this.excavarEntrada(preferencias.posicionInicial);
		this.subida = Mapa.obtenerTile(inicioDeLaCueva);
		this.excavarCueva(inicioDeLaCueva, preferencias, this.tilesExcavados);
		this.taparUnPasillo(this.subida, this.tilesExcavados);
	}

	/** La cueva, para los cambios de su variante (VARE-1 de `specs/archivo/47-variantes-de-locaciones.md`). Su fondo es el piso más alejado. */
	public estructura (): Estructura {
		return armarEstructura({ subida: this.subida, pisos: this.tilesExcavados });
	}

	/**
	 * Un derrumbe que tapa un pasillo sin salida (BARI-5 de `specs/archivo/20-cerraduras-y-barreras.md`), con la pata de cabra en el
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
		paso.terreno = EntidadFactory.obtenerDefinicion('rubble');
		fondo.agregarItem(EntidadFactory.crearItem('crowbar'));
		// Con un patrón que enseña la armadura de cuero (APC-4 de `specs/archivo/22-aprender-recetas.md`).
		fondo.agregarItem(EntidadFactory.crearItem('leather_armor_pattern'));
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

	/** Pone la escalera de bajada en la entrada y la de subida debajo, y devuelve la posición de esta última. No modifica la entrada. */
	private excavarEntrada (posicionEntrada: PosicionLocal): PosicionLocal {
		const bajada: Tile = Mapa.obtenerTile(posicionEntrada);
		bajada.feature = EntidadFactory.obtenerDefinicion('downstairs');

		const debajo: PosicionLocal = { ...posicionEntrada, cz: posicionEntrada.cz + 1 };
		const subida: Tile = Mapa.obtenerTile(debajo);
		subida.feature = EntidadFactory.obtenerDefinicion('upstairs');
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

}

function transitable (tile: Tile): boolean {
	return !tile.terreno.flags.has('INTRANSITABLE');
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
};
