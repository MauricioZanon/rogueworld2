import Actor from '../../entidades/Actor';
import EntidadFactory from '../../entidades/EntidadFactory';
import { agregarAlInventario } from '../../entidades/inventario';
import { IdEntidad } from '../../types/types';
import { botin } from '../locaciones/botin';
import { ContextoDeFabrica } from '../locaciones/contexto';
import { ItemDelPlano, Plano } from '../locaciones/plano';
import Tile from '../Tile';

/** La empalizada: un cuadrado de lado 2 × RADIO + 1 alrededor del centro, con el portón en el medio del lado sur. */
const RADIO = 7;
/** Las camas, alrededor de la fogata. */
const CAMAS = [[-3, -3], [3, -3], [-3, 3], [3, 3]];
const BARRILES: [number, number, ItemDelPlano[]][] = [
	[-5, -5, [{ id: 'bread' }, { id: 'bread' }, { id: 'berry', cantidad: 6 }]],
	[5, -5, [{ id: 'arrow', cantidad: 15 }]],
];
const COFRE = { dx: 0, dy: -5 };
/** Donde esperan los bandidos, por su orden: alrededor de la fogata y, los que sobran, cerca del portón. */
const PUESTOS = [[-1, -2], [2, -1], [1, 2], [-2, 1], [0, 5], [-4, 0], [4, 0], [-2, -4], [2, 4]];

/**
 * El campamento de bandidos (spec `specs/archivo/30-locaciones-procedurales.md`, LOCN-5): una empalizada cuadrada con un portón al sur, una fogata
 * en el medio, camas alrededor, barriles con comida y flechas, y el cofre de los bandidos, cerrado con una llave que lleva el
 * primero de ellos. Son `2 + nivel`, quietos en su puesto; uno de cada tres es arquero.
 */
export default class CampamentoFactory {

	public porton: Tile | null = null;
	public fogata: Tile | null = null;
	public cofre: Tile | null = null;
	public readonly bandidos: Actor[] = [];
	private readonly plano: Plano;
	private readonly nivel: number;

	public constructor(contexto: ContextoDeFabrica) {
		this.plano = new Plano(contexto.centro);
		this.nivel = contexto.nivel;
	}

	public construir(): void {
		const p = this.plano;
		p.despejar(-RADIO - 2, -RADIO - 2, RADIO + 2, RADIO + 2);
		p.rectangulo(-RADIO, -RADIO, RADIO, RADIO, 'palisade', 'dirt_floor');
		this.porton = p.piso(0, RADIO, 'dirt_floor');
		this.fogata = p.feature(0, 0, 'campfire');
		CAMAS.forEach(([dx, dy]) => p.feature(dx, dy, 'straw_bed'));
		BARRILES.forEach(([dx, dy, items]) => {
			p.feature(dx, dy, 'barrel');
			p.items(dx, dy, items);
		});
		this.cofre = p.feature(COFRE.dx, COFRE.dy, 'iron_bound_chest');
		p.items(COFRE.dx, COFRE.dy, botin(this.nivel, 1 + this.nivel));
		this.ponerBandidos();
	}

	/** Cada uno en su puesto (o en el tile libre más cercano dentro de la empalizada); el primero, con la llave del cofre. */
	private ponerBandidos(): void {
		const cuantos = 2 + this.nivel;
		const adentro = (tile: Tile): boolean => {
			const { dx, dy } = this.plano.relativa(tile);
			return Math.max(Math.abs(dx), Math.abs(dy)) < RADIO && tile.items.length === 0 && !tile.feature;
		};
		for (let i = 0; i < cuantos; i++) {
			const [dx, dy] = PUESTOS[i % PUESTOS.length];
			const id: IdEntidad = i % 3 === 2 ? 'bandit_archer' : 'bandit';
			const bandido = this.plano.actor(dx, dy, id, 0, RADIO - 1, adentro);
			if (!bandido) continue;
			this.bandidos.push(bandido);
		}
		if (this.bandidos.length) agregarAlInventario(this.bandidos[0], EntidadFactory.crearItem('iron_key'));
	}

}
