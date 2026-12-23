import Actor, { OpcionesDeActor } from '../../entidades/Actor';
import { nombreAlAzar } from '../../entidades/creacion/creacion';
import EntidadFactory from '../../entidades/EntidadFactory';
import { agregarAlInventario } from '../../entidades/inventario';
import { prepararReposicion } from '../../entidades/reposicion';
import { IdEntidad } from '../../types/types';
import RNG from '../../utils/RNG/RNG';
import { botin, TABLA_GENERAL } from '../locaciones/botin';
import { ContextoDeFabrica } from '../locaciones/contexto';
import { ItemDelPlano, Plano } from '../locaciones/plano';
import Tile from '../Tile';

/** Una casa: el rectángulo de sus paredes (los extremos incluidos) y su puerta, en una de ellas. */
type Casa = { x0: number, y0: number, x1: number, y1: number, puerta: [number, number] };

/** Un aldeano: quién es, su cama (su hogar), dónde trabaja y, si hace falta, qué más tiene alrededor. */
type Vecino = { id: IdEntidad, cama: [number, number], trabajo: [number, number] };

/** La plaza: el rectángulo de tierra entre las dos filas de casas, con el pozo y el brasero. */
const PLAZA = { x0: -13, y0: -5, x1: 13, y1: 5 };
const POZO: [number, number] = [0, 0];
const BRASERO: [number, number] = [0, -2];

const TIENDA: Casa = { x0: -12, y0: -11, x1: -6, y1: -6, puerta: [-9, -6] };
const HERRERIA: Casa = { x0: -3, y0: -11, x1: 3, y1: -6, puerta: [0, -6] };
const CASA_DEL_CURANDERO: Casa = { x0: 6, y0: -11, x1: 12, y1: -6, puerta: [9, -6] };
const CUARTEL: Casa = { x0: -12, y0: 6, x1: -6, y1: 11, puerta: [-9, 6] };
const CASA_OESTE: Casa = { x0: -3, y0: 6, x1: 3, y1: 11, puerta: [0, 6] };
const CASA_ESTE: Casa = { x0: 6, y0: 6, x1: 12, y1: 11, puerta: [9, 6] };
const CASAS = [TIENDA, HERRERIA, CASA_DEL_CURANDERO, CUARTEL, CASA_OESTE, CASA_ESTE];

/** Los aldeanos, en este orden: cada uno con su cama y su trabajo. Los guardias y los aldeanos trabajan en la plaza. */
const VECINOS: Vecino[] = [
	{ id: 'merchant', cama: [-11, -10], trabajo: [-9, -8] },
	{ id: 'blacksmith', cama: [2, -7], trabajo: [0, -8] },
	{ id: 'healer', cama: [11, -10], trabajo: [9, -8] },
	{ id: 'guard', cama: [-11, 10], trabajo: [-5, 0] },
	{ id: 'guard', cama: [-7, 10], trabajo: [5, 0] },
	{ id: 'villager', cama: [-2, 10], trabajo: [-3, 3] },
	{ id: 'villager', cama: [11, 10], trabajo: [3, 3] },
];

/** Los muebles que no son camas: en la tienda y en las casas, barriles con comida; en la herrería, el horno y el yunque. */
const BARRILES: [number, number, ItemDelPlano[]][] = [
	[-7, -10, [{ id: 'bread' }, { id: 'bread' }, { id: 'flask_of_water', cantidad: 2 }]],
	[7, -10, [{ id: 'sprig_of_yarrow', cantidad: 3 }, { id: 'bandage', cantidad: 2 }]],
	[2, 10, [{ id: 'bread' }, { id: 'berry', cantidad: 6 }]],
	[7, 10, [{ id: 'bread' }, { id: 'flask_of_water' }]],
];
const HORNO: [number, number] = [-2, -10];
const YUNQUE: [number, number] = [2, -10];

/** Las monedas por nivel de quien comercia (ALD-3). */
const MONEDAS_POR_NIVEL: Partial<Record<IdEntidad, number>> = { merchant: 40, blacksmith: 20, healer: 20 };

/** Las razas de los aldeanos, con su chance (ALD-2): casi siempre humanos. */
const RAZAS: [string, number][] = [['human', 0.7], ['dwarf', 0.1], ['elf', 0.1], ['half_elf', 0.1]];

/**
 * Una aldea (spec `specs/archivo/32-aldeas-npc-y-comercio.md`, ALD-2 y ALD-3): una plaza de tierra con un pozo y un brasero, tres casas al norte (la
 * tienda, la herrería y la casa del curandero) y tres al sur (el cuartel y dos casas), todas de madera con su puerta hacia la
 * plaza. Siete aldeanos (el mercader, el herrero, el curandero, dos guardias y dos aldeanos), cada uno con su cama (su hogar)
 * y su trabajo, su raza y un nombre de su raza. Con el nivel, el mercader lleva más mercadería y los que comercian, más monedas.
 */
export default class AldeaFactory {

	public readonly casas: { tile: Tile, puerta: Tile }[] = [];
	public readonly aldeanos: Actor[] = [];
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
		p.despejar(-14, -13, 14, 13);
		for (let dx = PLAZA.x0; dx <= PLAZA.x1; dx++) {
			for (let dy = PLAZA.y0; dy <= PLAZA.y1; dy++) p.piso(dx, dy, 'dirt_floor');
		}
		this.pozo = p.feature(...POZO, 'well');
		p.feature(...BRASERO, 'brazier');
		CASAS.forEach((casa) => this.construirCasa(casa));
		VECINOS.forEach(({ cama }) => p.feature(...cama, 'straw_bed'));
		BARRILES.forEach(([dx, dy, items]) => {
			p.feature(dx, dy, 'barrel');
			p.items(dx, dy, items);
		});
		p.feature(...HORNO, 'furnace');
		p.feature(...YUNQUE, 'anvil');
		VECINOS.forEach((vecino) => this.ponerVecino(vecino));
	}

	private construirCasa({ x0, y0, x1, y1, puerta }: Casa): void {
		const p = this.plano;
		p.rectangulo(x0, y0, x1, y1, 'wooden_wall', 'wooden_floor');
		const tile = p.terreno(...puerta, 'closed_door');
		this.casas.push({ tile: p.tile(Math.round((x0 + x1) / 2), Math.round((y0 + y1) / 2)), puerta: tile });
	}

	/** El aldeano en su trabajo (o el tile libre más cercano), con su cama de hogar; los que comercian, con sus monedas. */
	private ponerVecino({ id, cama, trabajo }: Vecino): void {
		const p = this.plano;
		const raza = razaAlAzar();
		const opciones: OpcionesDeActor = { raza, nombre: nombreAlAzar(raza, (n) => RNG.getRandomHasta(n)) };
		const aldeano = p.actor(...trabajo, id, 0, 3, (tile) => !tile.feature, opciones);
		if (!aldeano) return;
		aldeano.aiComp.hogar = p.posicion(...cama);
		aldeano.aiComp.trabajo = p.posicion(...trabajo);
		const monedas = (MONEDAS_POR_NIVEL[id] ?? 0) * this.nivel;
		if (monedas > 0) agregarAlInventario(aldeano, EntidadFactory.crearItem('coin', monedas));
		if (id === 'merchant') {
			botin(this.tabla, this.nivel, 1 + this.nivel)
				.forEach(({ id: item, cantidad }) => agregarAlInventario(aldeano, EntidadFactory.crearItem(item, cantidad)));
		}
		// Lo que repone cada semana: lo de sus datos y las monedas de su nivel, no el botín (RNM-1 de `specs/archivo/53-renovacion-del-mundo.md`).
		if (aldeano.comercio) prepararReposicion(aldeano, monedas);
		this.aldeanos.push(aldeano);
	}

}

/** Una raza de `RAZAS` por su chance, con el `RNG`. */
function razaAlAzar(): string {
	let valor = RNG.getRandom();
	for (const [raza, chance] of RAZAS) {
		if (valor < chance) return raza;
		valor -= chance;
	}
	return RAZAS[0][0];
}
