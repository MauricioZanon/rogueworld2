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
		const inicioDeLaCueva = this.excavarEntrada(preferencias.posicionInicial);
		this.excavarCueva(inicioDeLaCueva, preferencias, tilesExcavados);
		this.crearActores(tilesExcavados);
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
