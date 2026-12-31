import Actor from '../../entidades/Actor';
import { esDeDia } from '../../entidades/AI-states/rutina';
import { Casa, construirCasa, ponerVecino, topeSemanalDe, Vecino } from '../aldea/vecinos';
import { TABLA_GENERAL } from '../locaciones/botin';
import { mercenarioDelNivel, ponerRecluta } from '../locaciones/compañia';
import { ContextoDeFabrica } from '../locaciones/contexto';
import { ItemDelPlano, Plano } from '../locaciones/plano';
import Tile from '../Tile';

/** La muralla: un cuadrado de lado 2 × RADIO + 1 alrededor del centro, con un portón al norte y otro al sur. */
const RADIO = 21;
/** La calle, de portón a portón (y unos tiles más), y la plaza. */
const CALLE = 1;
const FIN_DE_LA_CALLE = 24;
const PLAZA = { x0: -7, y0: -5, x1: 7, y1: 5 };
const POZO: [number, number] = [4, 0];
const BRASEROS: [number, number][] = [[-4, 0], [3, -18], [3, 18]];

const BIBLIOTECA: Casa = { x0: -19, y0: -18, x1: -11, y1: -11, puerta: [-15, -11] };
const HERRERIA: Casa = { x0: -9, y0: -18, x1: -3, y1: -11, puerta: [-6, -11] };
const ALQUIMISTA: Casa = { x0: 5, y0: -18, x1: 11, y1: -11, puerta: [8, -11] };
const TIENDA: Casa = { x0: 13, y0: -18, x1: 19, y1: -11, puerta: [16, -11] };
const POSADA: Casa = { x0: -19, y0: -5, x1: -9, y1: 5, puerta: [-9, 0] };
const CUARTEL: Casa = { x0: 9, y0: -5, x1: 19, y1: 5, puerta: [9, 0] };
const CURANDERO: Casa = { x0: -19, y0: 11, x1: -11, y1: 18, puerta: [-15, 11] };
const CASAS: Casa[] = [
	{ x0: -9, y0: 11, x1: -3, y1: 18, puerta: [-6, 11] },
	{ x0: 5, y0: 11, x1: 11, y1: 18, puerta: [8, 11] },
	{ x0: 13, y0: 11, x1: 19, y1: 18, puerta: [16, 11] },
];

/** Los vecinos, en este orden. Los porteros y el posadero están siempre en su puesto: no tienen cama. */
const VECINOS: Vecino[] = [
	{ id: 'gatekeeper', trabajo: [0, RADIO - 1] },
	{ id: 'gatekeeper', trabajo: [0, 1 - RADIO] },
	{ id: 'librarian', cama: [-18, -17], trabajo: [-15, -14] },
	{ id: 'master_blacksmith', cama: [-4, -17], trabajo: [-6, -14] },
	{ id: 'alchemist', cama: [10, -17], trabajo: [8, -14] },
	{ id: 'merchant', cama: [18, -17], trabajo: [16, -14] },
	{ id: 'innkeeper', trabajo: [-11, -2] },
	{ id: 'healer', cama: [-18, 17], trabajo: [-15, 14] },
	{ id: 'guard', cama: [18, -4], trabajo: [6, -3] },
	{ id: 'guard', cama: [18, -2], trabajo: [-6, 3] },
	{ id: 'guard', cama: [18, 2], trabajo: [0, 9] },
	{ id: 'villager', cama: [-8, 17], trabajo: [-3, 3] },
	{ id: 'villager', cama: [-4, 17], trabajo: [2, 4] },
	{ id: 'villager', cama: [10, 17], trabajo: [3, -4] },
	{ id: 'villager', cama: [18, 17], trabajo: [-2, -4] },
];
/** Las monedas por nivel que gasta el pueblo, como mucho, en una semana (BEC-2 de `specs/archivo/65-balance-de-supervivencia.md`). */
export const TOPE_SEMANAL_DEL_PUEBLO = topeSemanalDe(VECINOS);
/** Dónde espera, en la posada, el que se contrata. */
const MERCENARIO: [number, number] = [-12, 2];
/** Las camas de la posada. */
const CAMAS: [number, number][] = [[-18, -4], [-18, -2], [-18, 2], [-18, 4]];
/** Los estantes de la biblioteca. */
const ESTANTES: [number, number][] = [[-16, -17], [-15, -17], [-14, -17], [-13, -17], [-12, -17], [-18, -14], [-18, -13], [-12, -14], [-12, -13]];
const BARRILES: [number, number, ItemDelPlano[]][] = [
	[14, -17, [{ id: 'bread' }, { id: 'flask_of_water' }]],
	[-10, -4, [{ id: 'flask_of_beer' }, { id: 'bread' }]],
	[-12, 17, [{ id: 'bandage', cantidad: 2 }]],
	[-8, 13, [{ id: 'bread' }]],
];

/**
 * Un pueblo (LPB-4 de `specs/archivo/62-locaciones-por-nivel.md`): una aldea grande con una muralla de mampostería y dos portones, que sus porteros traban de noche. Tiene una biblioteca, un
 * maestro herrero con su forja, un alquimista, una tienda, un curandero, un cuartel y una posada donde se alquila una cama. Como en la aldea, lo que
 * se encuentra ahí es de alguien: no hay cofres.
 */
export default class PuebloFactory {

	/** El del sur y el del norte. */
	public readonly portones: Tile[] = [];
	public readonly vecinos: Actor[] = [];
	public readonly camasDeLaPosada: Tile[] = [];
	public mercenario: Actor | null = null;
	public forja: Tile | null = null;
	public pozo: Tile | null = null;
	private readonly plano: Plano;
	private readonly nivel: number;
	private readonly tabla: string;

	public constructor(contexto: ContextoDeFabrica) {
		this.plano = new Plano(contexto.centro);
		this.nivel = contexto.nivel;
		this.tabla = contexto.botin ?? TABLA_GENERAL;
	}

	public construir(): void {
		const p = this.plano;
		p.despejar(-RADIO - 2, -RADIO - 2, RADIO + 2, RADIO + 2);
		this.construirMuralla();
		for (let dx = PLAZA.x0; dx <= PLAZA.x1; dx++) {
			for (let dy = PLAZA.y0; dy <= PLAZA.y1; dy++) p.piso(dx, dy, 'dirt_floor');
		}
		for (let dy = -FIN_DE_LA_CALLE; dy <= FIN_DE_LA_CALLE; dy++) {
			for (let dx = -CALLE; dx <= CALLE; dx++) {
				if (Math.abs(dy) !== RADIO) p.piso(dx, dy, 'dirt_road');
			}
		}
		this.pozo = p.feature(...POZO, 'well');
		BRASEROS.forEach((brasero) => p.feature(...brasero, 'brazier'));
		[BIBLIOTECA, HERRERIA, ALQUIMISTA, TIENDA, POSADA, CUARTEL, CURANDERO, ...CASAS].forEach((casa) => construirCasa(p, casa));
		this.amueblar();
		VECINOS.forEach((vecino) => {
			const puesto = ponerVecino(p, vecino, this.nivel, this.tabla);
			if (puesto) this.vecinos.push(puesto);
		});
		// En la posada, alguien que se contrata (SEC-1 de `specs/archivo/66-seguidores.md`).
		this.mercenario = ponerRecluta(p, mercenarioDelNivel(this.nivel), MERCENARIO, this.vecinos.find(({ id }) => id === 'innkeeper'));
	}

	/** La muralla y los portones, que a la noche se construyen ya trabados. La tranca, del lado de adentro. */
	private construirMuralla(): void {
		const p = this.plano;
		for (let i = -RADIO; i <= RADIO; i++) {
			([[i, -RADIO], [i, RADIO], [-RADIO, i], [RADIO, i]] as const).forEach(([dx, dy]) => p.terreno(dx, dy, 'masonry_wall'));
		}
		const deDia = esDeDia();
		this.portones.push(p.terreno(0, RADIO, deDia ? 'open_gate_north' : 'barred_gate_north'));
		this.portones.push(p.terreno(0, -RADIO, deDia ? 'open_gate_south' : 'barred_gate_south'));
	}

	private amueblar(): void {
		const p = this.plano;
		VECINOS.forEach(({ cama }) => {
			if (cama) p.feature(...cama, 'straw_bed');
		});
		ESTANTES.forEach((estante) => p.feature(...estante, 'bookshelf'));
		CAMAS.forEach((cama) => this.camasDeLaPosada.push(p.feature(...cama, 'inn_bed')));
		p.feature(-14, -4, 'fireplace');
		this.forja = p.feature(-8, -17, 'forge');
		p.feature(-8, -15, 'anvil');
		p.feature(-6, -17, 'furnace');
		p.feature(6, -17, 'alchemy_bench');
		BARRILES.forEach(([dx, dy, items]) => {
			p.feature(dx, dy, 'barrel');
			p.items(dx, dy, items);
		});
	}

}
