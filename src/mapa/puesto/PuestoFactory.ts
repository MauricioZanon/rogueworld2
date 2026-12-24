import Actor from '../../entidades/Actor';
import EntidadFactory from '../../entidades/EntidadFactory';
import { agregarAlInventario } from '../../entidades/inventario';
import { TABLA_GENERAL } from '../locaciones/botin';
import { ContextoDeFabrica } from '../locaciones/contexto';
import { Plano } from '../locaciones/plano';
import Tile from '../Tile';

/** El puesto: el rectángulo de sus paredes, con la puerta hacia el camino. */
const PUESTO = { x0: -5, y0: -6, x1: 5, y1: 0 };
const PUERTA: [number, number] = [0, 0];
/** Las filas del camino, que pasa de largo de este a oeste. */
const CAMINO = { y0: 2, y1: 3, largo: 15 };
/** Los matorrales donde esperan los salteadores, a los lados del camino; los que sobran, cerca. */
const MATORRALES: [number, number][] = [[-8, 1], [8, 4], [-6, 4], [9, 1], [-10, 5], [6, 5], [-12, 1]];

/**
 * Un puesto saqueado al borde de un camino (LPA-3 de `specs/archivo/62-locaciones-por-nivel.md`): quedan la puerta rota, lo que no se llevaron y la caja
 * fuerte, todavía cerrada: la llave la tiene uno de los salteadores, escondidos en los matorrales del camino. El camino (`dirt_road`) se anda más rápido.
 */
export default class PuestoFactory {

	public cajaFuerte: Tile | null = null;
	public puerta: Tile | null = null;
	public readonly camino: Tile[] = [];
	/** Los salteadores: el primero lleva la llave. */
	public readonly enemigos: Actor[] = [];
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
		p.despejar(-12, -8, 12, 7);
		for (let dx = -CAMINO.largo; dx <= CAMINO.largo; dx++) {
			for (let dy = CAMINO.y0; dy <= CAMINO.y1; dy++) this.camino.push(p.piso(dx, dy, 'dirt_road'));
		}
		p.rectangulo(PUESTO.x0, PUESTO.y0, PUESTO.x1, PUESTO.y1, 'wooden_wall', 'wooden_floor');
		this.puerta = p.piso(...PUERTA, 'broken_door');
		p.piso(0, 1, 'dirt_road');
		p.feature(-4, -5, 'straw_bed');
		p.feature(-4, -3, 'barrel');
		p.items(-4, -3, [{ id: 'bread' }, { id: 'flask_of_water' }]);
		p.feature(-2, -4, 'broken_chest');
		p.feature(2, -2, 'pile_of_bones');
		this.cajaFuerte = p.feature(4, -5, 'iron_bound_chest');
		p.botin(4, -5, this.tabla, this.nivel, 2 + this.nivel);
		this.ponerSalteadores();
	}

	private ponerSalteadores(): void {
		const p = this.plano;
		MATORRALES.forEach(([dx, dy]) => p.feature(dx, dy, 'bush'));
		const afuera = (tile: Tile): boolean => {
			const { dx, dy } = p.relativa(tile);
			return dy > 0 || Math.abs(dx) > PUESTO.x1;
		};
		this.enemigos.push(...p.grupo(0, 0, 'bandit_ambush', this.nivel, { puestos: MATORRALES, aceptar: afuera }));
		if (this.enemigos.length) agregarAlInventario(this.enemigos[0], EntidadFactory.crearItem('iron_key'));
	}

}
