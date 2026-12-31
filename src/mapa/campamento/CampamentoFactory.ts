import Actor from '../../entidades/Actor';
import EntidadFactory from '../../entidades/EntidadFactory';
import { agregarAlInventario } from '../../entidades/inventario';
import { TABLA_GENERAL } from '../locaciones/botin';
import { ponerCautivo } from '../locaciones/compañia';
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
/** Donde tienen al cautivo, lejos del portón. */
const CAUTIVO: [number, number] = [3, -5];
const COFRE = { dx: 0, dy: -5 };
/** Donde esperan los del grupo, por su orden: alrededor de la fogata y, los que sobran, cerca del portón. */
const PUESTOS: [number, number][] = [[-1, -2], [2, -1], [1, 2], [-2, 1], [0, 5], [-4, 0], [4, 0], [-2, -4], [2, 4]];

/**
 * El campamento de bandidos (spec `specs/archivo/30-locaciones-procedurales.md`, LOCN-5): una empalizada cuadrada con un portón al sur, una fogata
 * en el medio, camas alrededor, barriles con comida y flechas, y el cofre de los bandidos, cerrado con una llave que lleva el
 * primero de ellos. Son un grupo de su facción (`specs/archivo/57-niveles-del-mundo.md`, NVF-2), cada uno quieto en su puesto: en `bandit_gang`,
 * `2 + nivel`, uno de cada tres arquero.
 */
export default class CampamentoFactory {

	public porton: Tile | null = null;
	public fogata: Tile | null = null;
	public cofre: Tile | null = null;
	public readonly enemigos: Actor[] = [];
	public cautivo: Actor | null = null;
	private readonly plano: Plano;
	private readonly nivel: number;
	private readonly faccion: string;
	private readonly tabla: string;

	public constructor(contexto: ContextoDeFabrica) {
		this.plano = new Plano(contexto.centro);
		this.nivel = contexto.nivel;
		this.faccion = contexto.faccion ?? 'bandits';
		this.tabla = contexto.botin ?? TABLA_GENERAL;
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
		p.botin(COFRE.dx, COFRE.dy, this.tabla, this.nivel, 1 + this.nivel);
		this.ponerEnemigos();
		// Uno de cada dos tiene a alguien atado en el fondo (SEC-5 de `specs/archivo/66-seguidores.md`).
		this.cautivo = ponerCautivo(p, CAUTIVO);
	}

	/**
	 * Cada uno en su puesto (o en el tile libre más cercano dentro de la empalizada); el primero, con la llave del cofre. Si la facción tiene un
	 * jefe para ese nivel (el capitán, desde el 4: CRE-1 de `specs/archivo/61-criaturas.md`), es él.
	 */
	private ponerEnemigos(): void {
		const adentro = (tile: Tile): boolean => {
			const { dx, dy } = this.plano.relativa(tile);
			return Math.max(Math.abs(dx), Math.abs(dy)) < RADIO && tile.items.length === 0 && !tile.feature;
		};
		this.enemigos.push(...this.plano.encuentro(0, 0, this.faccion, this.nivel, { radio: RADIO - 1, rol: 'jefe', aceptar: adentro, puestos: PUESTOS }));
		if (this.enemigos.length) agregarAlInventario(this.enemigos[0], EntidadFactory.crearItem('iron_key'));
	}

}
