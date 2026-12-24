import Actor from '../../entidades/Actor';
import { TABLA_GENERAL } from '../locaciones/botin';
import { ContextoDeFabrica } from '../locaciones/contexto';
import { Plano } from '../locaciones/plano';
import Tile from '../Tile';

/** La isla y el barro maldito que la rodea: hasta qué distancia euclídea del centro llega cada uno. */
const ISLA = 4.5;
const BARRO = 11.5;
/** Las pilas de huesos con lo que llevaban los que cruzaron. */
const HUESOS: [number, number][] = [[-2, -3], [3, -1], [0, 3]];

/**
 * La guarida del trol del pantano (LPB-3 de `specs/archivo/62-locaciones-por-nivel.md`): una isla en medio del barro maldito, que enferma a quien lo pisa, con el trol más viejo (el jefe) y
 * huesos con lo que llevaban los que cruzaron antes. Solo el fuego le hace heridas que no se cierran.
 */
export default class GuaridaDelTrolFactory {

	public readonly huesos: Tile[] = [];
	/** Los del grupo, con el trol primero. */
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
		const hasta = Math.ceil(BARRO);
		for (let dx = -hasta; dx <= hasta; dx++) {
			for (let dy = -hasta; dy <= hasta; dy++) {
				const distancia = Math.hypot(dx, dy);
				if (distancia < BARRO) p.piso(dx, dy, distancia < ISLA ? 'dirt_floor' : 'cursed_mire');
			}
		}
		HUESOS.forEach(([dx, dy], i) => {
			this.huesos.push(p.feature(dx, dy, 'pile_of_bones'));
			p.botin(dx, dy, this.tabla, this.nivel, i === 0 ? 2 : 1);
		});
		const enLaIsla = (tile: Tile): boolean => {
			const { dx, dy } = p.relativa(tile);
			return Math.hypot(dx, dy) < ISLA && !tile.feature;
		};
		this.enemigos.push(...p.grupo(0, 0, 'troll_lair', this.nivel, { aceptar: enLaIsla }));
	}

}
