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

const CANTIDAD_GOBLINS = 20;

export default class CuevaFactory {
	public crearCueva (preferencias: PreferenciasCuevaConPasillos): void {
		const tilesExcavados: Set<Tile> = new Set<Tile>();
		this.excavarEntrada(preferencias.posicionInicial);
		this.excavarCueva(preferencias, tilesExcavados);
		this.crearActores(tilesExcavados);
	}

	private excavarEntrada (posicionEntrada: PosicionLocal): void {
		let tile: Tile = Mapa.obtenerTile(posicionEntrada);
		tile.feature = EntidadFactory.obtenerDefinicion('escalera_bajada');
		posicionEntrada.cz++;

		tile = Mapa.obtenerTile(posicionEntrada);
		tile.feature = EntidadFactory.obtenerDefinicion('escalera_subida');
		excavar(tile);
	}

	private excavarCueva (preferencias: PreferenciasCuevaConPasillos, tilesExcavados: Set<Tile>): void {
		const direccionInicial: Direccion = preferencias.direccionInicial || RNG.getElementoRandom([NORTE, ESTE, SUR, OESTE]);
		const { posicionInicial, tamaño } = preferencias;
		let excavadores: Excavador[] = [new ExcavadorPasillos(posicionInicial, direccionInicial, preferencias)];

		let turnosDesdeUltimoExcavadorNuevo = 0;
		while (tilesExcavados.size < tamaño) {
			excavadores.forEach((excavador) => {
				tilesExcavados.add(excavador.avanzar());
				if (excavador instanceof ExcavadorPasillos) {
					turnosDesdeUltimoExcavadorNuevo++;
					if (turnosDesdeUltimoExcavadorNuevo > 25 && RNG.getRandom() > 0.9) {
						excavadores = [excavador, ...this.crearNuevosExcavadores(excavador.posicion, preferencias)];
						this.crearNuevosExcavadores(excavador.posicion, preferencias);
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
	private crearActores (tilesExcavados: Set<Tile>): void {
		const tilesLibres: Tile[] = Array.from(tilesExcavados).filter((tile) => tile.estaLibre());
		for (let i = 0; i < CANTIDAD_GOBLINS && tilesLibres.length; i++) {
			const [tile] = tilesLibres.splice(RNG.getRandomHasta(tilesLibres.length), 1);
			tile.actor = EntidadFactory.crearEntidad('goblin');
		}
	}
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
