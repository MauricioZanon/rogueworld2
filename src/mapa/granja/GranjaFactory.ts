import { IdEntidad } from '../../types/types';
import RNG from '../../utils/RNG/RNG';
import { ContextoDeFabrica } from '../locaciones/contexto';
import { ItemDelPlano, Plano } from '../locaciones/plano';
import Tile from '../Tile';

/** Las herramientas que pueden quedar en el cofre de la casa: una, al azar. */
const HERRAMIENTAS: IdEntidad[] = ['pala', 'hacha', 'pico', 'garrote'];
const EN_EL_BARRIL: ItemDelPlano[] = [{ id: 'pan' }, { id: 'pan' }, { id: 'baya', cantidad: 8 }, { id: 'frasco_agua', cantidad: 2 }];
/** El huerto: la empalizada (los extremos incluidos) y el portón, en el medio del lado sur. */
const HUERTO = { x0: 1, y0: -6, x1: 9, y1: 3, porton: 5 };
/** Las filas de arbustos del huerto (una sí y una no) y su chance de seguir en pie. */
const FILAS_DEL_HUERTO = [-4, -2, 0];
const CHANCE_DE_ARBUSTO = 0.8;

/**
 * Una granja abandonada (spec `specs/archivo/locaciones-procedurales.md`, LOCN-3), sin enemigos: al oeste del centro, una casa de madera con
 * puerta, una cama, un barril con comida y un cofre con una herramienta; al este, un huerto cercado con filas de arbustos de
 * bayas; y un pozo frente a la casa.
 */
export default class GranjaFactory {

	public puerta: Tile | null = null;
	public cama: Tile | null = null;
	public barril: Tile | null = null;
	public cofre: Tile | null = null;
	public pozo: Tile | null = null;
	public readonly arbustos: Tile[] = [];
	private readonly plano: Plano;

	public constructor(contexto: ContextoDeFabrica) {
		this.plano = new Plano(contexto.centro);
	}

	public construir(): void {
		this.plano.despejar(-10, -8, 10, 6);
		this.construirCasa();
		this.pozo = this.plano.piso(-6, 2, 'agua_poco_profunda');
		this.construirHuerto();
	}

	private construirCasa(): void {
		const p = this.plano;
		p.rectangulo(-8, -6, -1, -1, 'pared_madera', 'piso_madera');
		this.puerta = p.terreno(-4, -1, 'puerta_cerrada');
		this.cama = p.feature(-7, -5, 'cama');
		this.barril = p.feature(-2, -5, 'barril');
		p.items(-2, -5, EN_EL_BARRIL);
		this.cofre = p.feature(-2, -2, 'cofre');
		p.items(-2, -2, [{ id: RNG.getElementoRandom(HERRAMIENTAS) }, { id: 'fibra', cantidad: 4 }, { id: 'venda', cantidad: 2 }]);
	}

	private construirHuerto(): void {
		const p = this.plano;
		const { x0, y0, x1, y1, porton } = HUERTO;
		p.rectangulo(x0, y0, x1, y1, 'empalizada', 'piso_tierra');
		p.piso(porton, y1, 'piso_tierra');
		FILAS_DEL_HUERTO.forEach((dy) => {
			for (let dx = x0 + 2; dx < x1; dx += 2) {
				if (RNG.getRandom() < CHANCE_DE_ARBUSTO) this.arbustos.push(p.feature(dx, dy, 'arbusto_bayas'));
			}
		});
	}

}
