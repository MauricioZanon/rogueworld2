import Actor from '../../entidades/Actor';
import EntidadFactory from '../../entidades/EntidadFactory';
import { agregarAlInventario } from '../../entidades/inventario';
import { TABLA_GENERAL } from '../locaciones/botin';
import { ponerCautivo } from '../locaciones/compañia';
import { ContextoDeFabrica } from '../locaciones/contexto';
import { Plano } from '../locaciones/plano';
import { obtenerGlobal } from '../Posicion';
import { abrirPaso } from '../subsuelo/entradas';
import Tile from '../Tile';

type Sala = { x0: number, y0: number, x1: number, y1: number };

/** El primer nivel: la entrada, el corral (al oeste, con la palanca), el salón grande (al este) y la armería (al norte de él). */
const ENTRADA: Sala = { x0: -4, y0: -4, x1: 4, y1: 4 };
const CORRAL: Sala = { x0: -14, y0: -4, x1: -6, y1: 4 };
const SALON: Sala = { x0: 9, y0: -5, x1: 21, y1: 5 };
const ARMERIA: Sala = { x0: 12, y0: -11, x1: 18, y1: -5 };
/** Los rastrillos: el del pasillo del salón y el de la armería. Los levanta la misma palanca. */
const RASTRILLOS: [number, number][] = [[6, 0], [15, -5]];
const PALANCA: [number, number] = [-13, 0];
/** El otro camino al salón: sale por el sur de la entrada y pasa bajo el agua. */
const DESVIO: [number, number][] = [
	[0, 4], [0, 5], [0, 6], [0, 7], [1, 7], [2, 7], [3, 7], [4, 7], [5, 7], [6, 7], [7, 7], [8, 7], [9, 7], [10, 7], [11, 7], [12, 7], [12, 6], [12, 5],
];
/** Los tramos del desvío que están inundados, por su orden en `DESVIO`. */
const INUNDADO = { desde: 6, hasta: 11 };
const BAJADA: [number, number] = [19, 3];
/** El segundo nivel: la antesala, con la subida, y el salón del caudillo, al oeste. */
const ANTESALA: Sala = { x0: 14, y0: -2, x1: 22, y1: 6 };
const SALON_DEL_CAUDILLO: Sala = { x0: -4, y0: -6, x1: 10, y1: 8 };
/** El hueco de la antesala, al este, por el que los goblins salen a las cavernas. */
const SALIDA: [number, number] = [22, 2];
const TRONO: [number, number] = [-1, 1];
const COFRE_DEL_CAUDILLO: [number, number] = [-3, 1];
/** La horda, en el salón. */
const PUESTOS: [number, number][] = [[0, 0], [2, 1], [-2, 1], [1, -2], [-3, -1], [3, -2], [-1, 3], [4, 0], [0, 2]];
const PUESTOS_DEL_CAUDILLO: [number, number][] = [[0, 0], [3, -3], [3, 3], [5, 0], [2, -4], [2, 4], [7, -2], [7, 2]];
/** Los lobos del corral. */
const LOBOS = 3;

/**
 * La fortaleza goblin (LPC-1 de `specs/archivo/62-locaciones-por-nivel.md`): una cueva de dos niveles. En el primero, la entrada; al oeste, el corral de los lobos de guerra, con la palanca
 * de los rastrillos; al este, detrás de uno, el salón de la horda con sus fogatas y, detrás de otro, la armería. También se llega al salón por un pasaje
 * inundado, sin levantar nada. En el de abajo, después de una antesala a oscuras, el salón del caudillo (el jefe) con su botín. La antesala también da a
 * las cavernas del subsuelo profundo (SUD-2 de `specs/archivo/63-subsuelo-profundo.md`).
 */
export default class FortalezaGoblinFactory {

	public escalera: Tile | null = null;
	public subida: Tile | null = null;
	public bajada: Tile | null = null;
	public subidaDelFondo: Tile | null = null;
	/** El hueco por el que se sale al subsuelo profundo. */
	public salida: Tile | null = null;
	public palanca: Tile | null = null;
	public readonly rastrillos: Tile[] = [];
	public readonly pasaje: Tile[] = [];
	public armeria: Tile | null = null;
	/** El cofre del caudillo, del que lleva la llave. */
	public cofre: Tile | null = null;
	/** Los del salón y los lobos del corral. */
	public readonly enemigos: Actor[] = [];
	/** El caudillo y su guardia, en el nivel de abajo. */
	public readonly guardia: Actor[] = [];
	private readonly plano: Plano;
	public cautivo: Actor | null = null;
	private readonly nivel: number;
	private readonly faccion: string;
	private readonly tabla: string;

	public constructor(contexto: ContextoDeFabrica) {
		this.plano = new Plano(contexto.centro);
		this.nivel = contexto.nivel;
		this.faccion = contexto.faccion ?? 'goblins';
		this.tabla = contexto.botin ?? TABLA_GENERAL;
	}

	public construir(): void {
		this.construirBoca();
		this.construirPrimerNivel();
		this.construirSegundoNivel();
		this.ponerEnemigos();
	}

	/** En la superficie, un anillo de tierra apisonada con la boca de la cueva y una fogata. */
	private construirBoca(): void {
		const p = this.plano;
		p.despejar(-7, -7, 7, 7);
		for (let dx = -5; dx <= 5; dx++) {
			for (let dy = -5; dy <= 5; dy++) {
				const distancia = Math.hypot(dx, dy);
				if (distancia < 4.5) {
					p.piso(dx, dy, 'dirt_floor');
				} else if (distancia < 5.5 && !(Math.abs(dx) <= 1 && dy > 0)) {
					p.terreno(dx, dy, 'palisade');
				}
			}
		}
		p.feature(2, 2, 'campfire');
		this.escalera = p.feature(0, 0, 'downstairs');
	}

	private construirPrimerNivel(): void {
		const p = this.plano;
		[ENTRADA, CORRAL, SALON, ARMERIA].forEach((sala) => this.sala(sala, 1));
		this.subida = p.feature(0, 0, 'upstairs', 1);
		// Del corral a la entrada.
		p.pasillo([[-4, 0], [-5, 0], [-6, 0]], 'dirt_floor', 'stone_wall', 1);
		// De la entrada al salón, por el rastrillo.
		p.pasillo([[4, 0], [5, 0], [6, 0], [7, 0], [8, 0], [9, 0]], 'dirt_floor', 'stone_wall', 1);
		RASTRILLOS.forEach(([dx, dy]) => this.rastrillos.push(p.terreno(dx, dy, 'portcullis', 1)));
		this.palanca = p.feature(...PALANCA, 'lever_up', 1);
		const desvio = p.pasillo(DESVIO, 'dirt_floor', 'stone_wall', 1);
		desvio.slice(INUNDADO.desde, INUNDADO.hasta + 1).forEach((tile) => {
			const { dx, dy } = p.relativa(tile);
			this.pasaje.push(p.terreno(dx, dy, 'flooded_passage', 1));
		});
		[[12, -3], [18, -3], [11, 3]].forEach(([dx, dy]) => p.feature(dx, dy, 'campfire', 1));
		this.armeria = p.feature(15, -10, 'wooden_chest', 1);
		p.items(15, -10, [
			{ id: 'iron_spear' }, { id: 'iron_mace' }, { id: 'steel_dagger' }, { id: 'steel_longsword' }, { id: 'steel_arrow', cantidad: 12 }, { id: 'steel_ingot', cantidad: 2 },
		], 1);
		p.botin(15, -10, this.tabla, this.nivel, 1, 1);
		this.bajada = p.feature(...BAJADA, 'downstairs', 1);
	}

	private construirSegundoNivel(): void {
		const p = this.plano;
		[ANTESALA, SALON_DEL_CAUDILLO].forEach((sala) => this.sala(sala, 2));
		this.subidaDelFondo = p.feature(...BAJADA, 'upstairs', 2);
		p.pasillo([[14, 1], [13, 1], [12, 1], [11, 1], [10, 1]], 'dirt_floor', 'stone_wall', 2);
		[[1, -4], [1, 6]].forEach(([dx, dy]) => p.feature(dx, dy, 'campfire', 2));
		this.cofre = p.feature(...COFRE_DEL_CAUDILLO, 'iron_bound_chest', 2);
		p.botin(...COFRE_DEL_CAUDILLO, this.tabla, this.nivel, 4, 2);
		this.salida = p.piso(...SALIDA, 'dirt_floor', 2);
		const { x, y, z } = obtenerGlobal(this.salida.posicion);
		abrirPaso({ x: x + 1, y, z }, (lugar) => lugar.x > x + 1);
	}

	private ponerEnemigos(): void {
		const p = this.plano;
		this.enemigos.push(...p.encuentro(15, 0, this.faccion, this.nivel, { dz: 1, puestos: PUESTOS, aceptar: this.enLaSala(SALON) }));
		for (let i = 0; i < LOBOS; i++) {
			const lobo = p.actor(-10, i - 1, 'war_wolf', 1, 3, this.enLaSala(CORRAL));
			if (lobo) this.enemigos.push(lobo);
		}
		this.guardia.push(...p.encuentro(...TRONO, this.faccion, this.nivel, {
			dz: 2, rol: 'jefe', puestos: PUESTOS_DEL_CAUDILLO, aceptar: this.enLaSala(SALON_DEL_CAUDILLO),
		}));
		if (this.guardia.length) agregarAlInventario(this.guardia[0], EntidadFactory.crearItem('iron_key'));
		// En una de cada dos, alguien atado en el salón del caudillo (SEC-5 de `specs/archivo/66-seguidores.md`).
		this.cautivo = ponerCautivo(p, COFRE_DEL_CAUDILLO, { dz: 2, aceptar: this.enLaSala(SALON_DEL_CAUDILLO) });
	}

	private sala({ x0, y0, x1, y1 }: Sala, dz: number): void {
		this.plano.rectangulo(x0, y0, x1, y1, 'stone_wall', 'dirt_floor', dz);
	}

	private enLaSala({ x0, y0, x1, y1 }: Sala): (tile: Tile) => boolean {
		return (tile) => {
			const { dx, dy } = this.plano.relativa(tile);
			return !tile.feature && dx > x0 && dx < x1 && dy > y0 && dy < y1;
		};
	}

}
