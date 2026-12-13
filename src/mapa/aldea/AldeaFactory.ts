import Actor, { OpcionesDeActor } from '../../entidades/Actor';
import { nombreAlAzar } from '../../entidades/creacion/creacion';
import EntidadFactory from '../../entidades/EntidadFactory';
import { agregarAlInventario } from '../../entidades/inventario';
import { IdEntidad } from '../../types/types';
import RNG from '../../utils/RNG/RNG';
import { botin } from '../locaciones/botin';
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
	{ id: 'mercader', cama: [-11, -10], trabajo: [-9, -8] },
	{ id: 'herrero', cama: [2, -7], trabajo: [0, -8] },
	{ id: 'curandero', cama: [11, -10], trabajo: [9, -8] },
	{ id: 'guardia', cama: [-11, 10], trabajo: [-5, 0] },
	{ id: 'guardia', cama: [-7, 10], trabajo: [5, 0] },
	{ id: 'aldeano', cama: [-2, 10], trabajo: [-3, 3] },
	{ id: 'aldeano', cama: [11, 10], trabajo: [3, 3] },
];

/** Los muebles que no son camas: en la tienda y en las casas, barriles con comida; en la herrería, el horno y el yunque. */
const BARRILES: [number, number, ItemDelPlano[]][] = [
	[-7, -10, [{ id: 'pan' }, { id: 'pan' }, { id: 'frasco_agua', cantidad: 2 }]],
	[7, -10, [{ id: 'milenrama', cantidad: 3 }, { id: 'venda', cantidad: 2 }]],
	[2, 10, [{ id: 'pan' }, { id: 'baya', cantidad: 6 }]],
	[7, 10, [{ id: 'pan' }, { id: 'frasco_agua' }]],
];
const HORNO: [number, number] = [-2, -10];
const YUNQUE: [number, number] = [2, -10];

/** Las monedas por nivel de quien comercia (ALD-3). */
const MONEDAS_POR_NIVEL: Partial<Record<IdEntidad, number>> = { mercader: 40, herrero: 20, curandero: 20 };

/** Las razas de los aldeanos, con su chance (ALD-2): casi siempre humanos. */
const RAZAS: [string, number][] = [['humano', 0.7], ['enano', 0.1], ['elfo', 0.1], ['semielfo', 0.1]];

/**
 * Una aldea (spec `specs/archivo/aldeas-npc-y-comercio.md`, ALD-2 y ALD-3): una plaza de tierra con un pozo y un brasero, tres casas al norte (la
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

	public constructor(contexto: ContextoDeFabrica) {
		this.plano = new Plano(contexto.centro);
		this.nivel = contexto.nivel;
	}

	public construir(): void {
		const p = this.plano;
		p.despejar(-14, -13, 14, 13);
		for (let dx = PLAZA.x0; dx <= PLAZA.x1; dx++) {
			for (let dy = PLAZA.y0; dy <= PLAZA.y1; dy++) p.piso(dx, dy, 'piso_tierra');
		}
		this.pozo = p.piso(...POZO, 'agua_poco_profunda');
		p.feature(...BRASERO, 'brasero');
		CASAS.forEach((casa) => this.construirCasa(casa));
		VECINOS.forEach(({ cama }) => p.feature(...cama, 'cama'));
		BARRILES.forEach(([dx, dy, items]) => {
			p.feature(dx, dy, 'barril');
			p.items(dx, dy, items);
		});
		p.feature(...HORNO, 'horno');
		p.feature(...YUNQUE, 'yunque');
		VECINOS.forEach((vecino) => this.ponerVecino(vecino));
	}

	private construirCasa({ x0, y0, x1, y1, puerta }: Casa): void {
		const p = this.plano;
		p.rectangulo(x0, y0, x1, y1, 'pared_madera', 'piso_madera');
		const tile = p.terreno(...puerta, 'puerta_cerrada');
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
		if (monedas > 0) agregarAlInventario(aldeano, EntidadFactory.crearItem('moneda', monedas));
		if (id === 'mercader') {
			botin(this.nivel, 1 + this.nivel)
				.filter((item) => item.id !== 'moneda')
				.forEach(({ id: item, cantidad }) => agregarAlInventario(aldeano, EntidadFactory.crearItem(item, cantidad ?? 1)));
		}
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
