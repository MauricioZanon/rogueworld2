import { IdEntidad } from '../../types/types';
import RNG from '../../utils/RNG/RNG';
import { ContextoDeFabrica } from '../locaciones/contexto';
import { Plano } from '../locaciones/plano';
import Tile from '../Tile';

/** Los santuarios, uno por escuela (spec `specs/archivo/35-aprender-hechizos.md`, CNH-2): el de un círculo o unas ruinas sale al azar. */
export const SANTUARIOS: IdEntidad[] = ['shrine_of_flame', 'shrine_of_life', 'shrine_of_thought', 'shrine_of_stone', 'shrine_of_shadow'];

/** Las ocho piedras del anillo, a 4 tiles del centro. */
const PIEDRAS = [[0, -4], [3, -3], [4, 0], [3, 3], [0, 4], [-3, 3], [-4, 0], [-3, -3]];

/**
 * Un círculo de piedras (spec `specs/archivo/35-aprender-hechizos.md`, CNH-4): un claro con ocho piedras en pie en un anillo alrededor de un
 * santuario de una escuela al azar, sobre un piso de piedra. Sin enemigos.
 */
export default class CirculoFactory {

	public santuario: Tile | null = null;
	public readonly piedras: Tile[] = [];
	private readonly plano: Plano;

	public constructor(contexto: ContextoDeFabrica) {
		this.plano = new Plano(contexto.centro);
	}

	public construir(): void {
		const p = this.plano;
		p.despejar(-6, -6, 6, 6);
		for (let dx = -1; dx <= 1; dx++) {
			for (let dy = -1; dy <= 1; dy++) {
				p.piso(dx, dy, 'stone_floor');
			}
		}
		PIEDRAS.forEach(([dx, dy]) => {
			const piedra = p.terreno(dx, dy, 'stone_wall');
			if (!piedra) return;
			p.feature(dx, dy, null);
			this.piedras.push(piedra);
		});
		this.santuario = p.feature(0, 0, RNG.getElementoRandom(SANTUARIOS));
	}

}
