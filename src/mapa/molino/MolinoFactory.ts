import Actor from '../../entidades/Actor';
import { TABLA_GENERAL } from '../locaciones/botin';
import { ContextoDeFabrica } from '../locaciones/contexto';
import { Plano } from '../locaciones/plano';
import Tile from '../Tile';

/** El molino: el rectángulo de sus paredes, con la puerta del lado del campo y el arroyo del otro. */
const MOLINO = { x0: 0, y0: -4, x1: 6, y1: 4 };
const PUERTA: [number, number] = [0, 0];
/** El arroyo que movía la rueda. */
const ARROYO = { x0: 7, x1: 9, largo: 11 };
/** El trigal, al oeste. */
const CAMPO = { x0: -11, y0: -5, x1: -3, y1: 5 };
/** Donde está la escalera, arriba y abajo. */
const ESCALERA: [number, number] = [5, -3];
/** Donde andan las ratas del sótano. */
const RATAS: [number, number][] = [[-1, 3], [1, 3], [-2, 1], [3, 3], [-3, 3], [0, 1]];

/**
 * Un molino abandonado (LPA-2 de `specs/archivo/62-locaciones-por-nivel.md`) al lado de un arroyo: la gran muela (`millstone`, que muele más rápido que un molinillo), un campo de trigo
 * maduro y, por la escalera, un sótano a oscuras con ratas gigantes y un cofre.
 */
export default class MolinoFactory {

	public puerta: Tile | null = null;
	public muela: Tile | null = null;
	public escalera: Tile | null = null;
	public subida: Tile | null = null;
	public cofre: Tile | null = null;
	public readonly trigo: Tile[] = [];
	public readonly agua: Tile[] = [];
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
		p.despejar(CAMPO.x0 - 1, -8, ARROYO.x1 + 1, 8);
		for (let dy = -ARROYO.largo; dy <= ARROYO.largo; dy++) {
			for (let dx = ARROYO.x0; dx <= ARROYO.x1; dx++) this.agua.push(p.piso(dx, dy, 'shallow_water'));
		}
		p.rectangulo(MOLINO.x0, MOLINO.y0, MOLINO.x1, MOLINO.y1, 'wooden_wall', 'wooden_floor');
		this.puerta = p.terreno(...PUERTA, 'closed_door');
		this.muela = p.feature(4, 1, 'millstone');
		p.feature(1, -3, 'barrel');
		p.items(1, -3, [{ id: 'flour', cantidad: 3 }]);
		for (let dx = CAMPO.x0; dx <= CAMPO.x1; dx++) {
			for (let dy = CAMPO.y0; dy <= CAMPO.y1; dy++) {
				// Un surco sí y uno no: se entra a cosechar.
				p.piso(dx, dy, 'tilled_soil');
				if (dy % 2 === 0) this.trigo.push(p.feature(dx, dy, 'ripe_wheat'));
			}
		}
		this.escalera = p.feature(...ESCALERA, 'downstairs');
		this.construirSotano();
	}

	private construirSotano(): void {
		const p = this.plano;
		p.rectangulo(MOLINO.x0 - 6, MOLINO.y0, MOLINO.x1, MOLINO.y1, 'stone_wall', 'dirt_floor', 1);
		this.subida = p.feature(...ESCALERA, 'upstairs', 1);
		this.cofre = p.feature(MOLINO.x0 - 5, 0, 'wooden_chest', 1);
		p.botin(MOLINO.x0 - 5, 0, this.tabla, this.nivel, 2, 1);
		p.botin(MOLINO.x0 - 5, 0, TABLA_GENERAL, this.nivel, 1 + this.nivel, 1);
		const adentro = (tile: Tile): boolean => {
			const { dx, dy } = p.relativa(tile);
			return !tile.feature && dx > MOLINO.x0 - 6 && dx < MOLINO.x1 && dy > MOLINO.y0 && dy < MOLINO.y1;
		};
		this.enemigos.push(...p.grupo(0, 0, 'mill_rats', this.nivel, { dz: 1, aceptar: adentro, puestos: RATAS }));
	}

}
