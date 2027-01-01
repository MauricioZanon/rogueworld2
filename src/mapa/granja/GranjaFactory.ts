import RNG from '../../utils/RNG/RNG';
import { botin } from '../locaciones/botin';
import { ContextoDeFabrica } from '../locaciones/contexto';
import { ItemDelPlano, Plano } from '../locaciones/plano';
import Tile from '../Tile';

/** La tabla de `botin.json` de la herramienta que quedó en el cofre de la casa. */
const TABLA_DE_LA_GRANJA = 'farm_tools';
const EN_EL_BARRIL: ItemDelPlano[] = [{ id: 'bread' }, { id: 'bread' }, { id: 'berry', cantidad: 8 }, { id: 'flask_of_water', cantidad: 2 }];
/** La bolsa de semillas de cada cultivo que quedó en el cofre (AGR-5 de `specs/archivo/55-agricultura-y-conservacion.md`). */
const SEMILLAS: ItemDelPlano[] = [{ id: 'wheat_seed', cantidad: 6 }, { id: 'turnip_seed', cantidad: 6 }, { id: 'onion_seed', cantidad: 6 }];
/** El huerto: la empalizada (los extremos incluidos) y el portón, en el medio del lado sur. */
const HUERTO = { x0: 1, y0: -6, x1: 9, y1: 3, porton: 5 };
/** Dónde están las gallinas: entre las filas de arbustos. */
const GALLINAS = [{ x: 4, y: -3 }, { x: 7, y: -1 }, { x: 3, y: 1 }];
/** Las filas de arbustos del huerto (una sí y una no) y su chance de seguir en pie. */
const FILAS_DEL_HUERTO = [-4, -2, 0];
const CHANCE_DE_ARBUSTO = 0.8;

/**
 * Una granja abandonada (spec `specs/archivo/30-locaciones-procedurales.md`, LOCN-3), sin enemigos, con tres gallinas sueltas: al oeste del centro, una casa de madera con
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
	private readonly nivel: number;
	private readonly tabla: string;

	public constructor(contexto: ContextoDeFabrica) {
		this.plano = new Plano(contexto.centro);
		this.nivel = contexto.nivel;
		this.tabla = contexto.botin ?? TABLA_DE_LA_GRANJA;
	}

	public construir(): void {
		this.plano.despejar(-10, -8, 10, 6);
		this.construirCasa();
		this.pozo = this.plano.feature(-6, 2, 'well');
		this.construirHuerto();
		this.soltarGallinas();
	}

	private construirCasa(): void {
		const p = this.plano;
		p.rectangulo(-8, -6, -1, -1, 'wooden_wall', 'wooden_floor');
		this.puerta = p.terreno(-4, -1, 'closed_door');
		this.cama = p.feature(-7, -5, 'straw_bed');
		this.barril = p.feature(-2, -5, 'barrel');
		p.items(-2, -5, EN_EL_BARRIL);
		this.cofre = p.feature(-2, -2, 'wooden_chest');
		p.items(-2, -2, [...botin(this.tabla, this.nivel, 1), { id: 'plant_fiber', cantidad: 4 }, { id: 'bandage', cantidad: 2 }, ...SEMILLAS]);
	}

	private construirHuerto(): void {
		const p = this.plano;
		const { x0, y0, x1, y1, porton } = HUERTO;
		p.rectangulo(x0, y0, x1, y1, 'palisade', 'dirt_floor');
		p.piso(porton, y1, 'dirt_floor');
		FILAS_DEL_HUERTO.forEach((dy) => {
			for (let dx = x0 + 2; dx < x1; dx += 2) {
				if (RNG.getRandom() < CHANCE_DE_ARBUSTO) this.arbustos.push(p.feature(dx, dy, 'berry_bush'));
			}
		});
	}

	/** Las gallinas que quedaron, sueltas en el huerto (DOM-1 de `specs/archivo/68-domar-y-criar.md`). Al final: lo demás queda donde estaba. */
	private soltarGallinas(): void {
		GALLINAS.forEach(({ x, y }) => this.plano.actor(x, y, 'hen'));
	}

}
