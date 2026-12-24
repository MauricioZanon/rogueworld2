import Actor from '../../entidades/Actor';
import RNG from '../../utils/RNG/RNG';
import type { Casa } from '../aldea/vecinos';
import { TABLA_GENERAL } from '../locaciones/botin';
import { ContextoDeFabrica } from '../locaciones/contexto';
import { Plano } from '../locaciones/plano';
import Tile from '../Tile';

/** La plaza, cubierta de ceniza, con el pozo en el medio. */
const PLAZA = { x0: -13, y0: -4, x1: 13, y1: 4 };
/** Las casas quemadas, y la del herrero, que resistió mejor. */
const CASAS: Casa[] = [
	{ x0: -12, y0: -11, x1: -6, y1: -5, puerta: [-9, -5] },
	{ x0: 6, y0: -11, x1: 12, y1: -5, puerta: [9, -5] },
	{ x0: -12, y0: 5, x1: -6, y1: 11, puerta: [-9, 5] },
	{ x0: 6, y0: 5, x1: 12, y1: 11, puerta: [9, 5] },
];
const HERRERIA: Casa = { x0: -3, y0: -11, x1: 3, y1: -5, puerta: [0, -5] };
/** La fracción de las paredes de una casa quemada que ya no están. */
const CHANCE_DE_HUECO = 0.35;
/** Dónde andan los necrófagos. */
const PUESTOS: [number, number][] = [[-9, -8], [9, 8], [0, 7], [9, -8], [-9, 8], [5, 0]];

/**
 * Una aldea saqueada (LPB-2 de `specs/archivo/62-locaciones-por-nivel.md`): ceniza, casas quemadas sin techo y necrófagos entre ellas. La herrería quedó en pie, con la puerta tapada por el
 * derrumbe: adentro están el yunque y una forja a medio hacer, que se termina con cuatro lingotes. El pozo de la plaza tiene agua limpia.
 */
export default class AldeaSaqueadaFactory {

	public pozo: Tile | null = null;
	public forja: Tile | null = null;
	public yunque: Tile | null = null;
	public derrumbe: Tile | null = null;
	/** El medio de cada casa quemada. */
	public readonly casas: Tile[] = [];
	public readonly cofres: Tile[] = [];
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
		p.despejar(-14, -13, 14, 13);
		for (let dx = PLAZA.x0; dx <= PLAZA.x1; dx++) {
			for (let dy = PLAZA.y0; dy <= PLAZA.y1; dy++) p.piso(dx, dy, RNG.getRandom() < 0.5 ? 'ash_floor' : 'dirt_floor');
		}
		this.pozo = p.feature(0, 0, 'well');
		CASAS.forEach((casa) => this.casas.push(this.construirQuemada(casa)));
		this.construirHerreria();
		// Lo que nadie se llevó: uno en cada una de las casas del este.
		[[11, -10], [11, 10]].forEach(([dx, dy]) => {
			this.cofres.push(p.feature(dx, dy, 'broken_chest'));
			p.botin(dx, dy, this.tabla, this.nivel, 2);
		});
		[[-3, 3], [6, -2], [-8, 9], [8, -9]].forEach(([dx, dy]) => p.feature(dx, dy, 'pile_of_bones'));
		for (let i = 0; i < 1 + this.nivel; i++) {
			const [dx, dy] = PUESTOS[i % PUESTOS.length];
			this.enemigos.push(...p.grupo(dx, dy, 'ghoul_pack', this.nivel, { aceptar: (tile) => !tile.feature }));
		}
	}

	private construirQuemada({ x0, y0, x1, y1, puerta }: Casa): Tile {
		const p = this.plano;
		p.rectangulo(x0, y0, x1, y1, 'wooden_wall', 'ash_floor').paredes.forEach((pared) => {
			const { dx, dy } = p.relativa(pared);
			if (RNG.getRandom() < CHANCE_DE_HUECO) p.piso(dx, dy, 'ash_floor');
		});
		p.piso(...puerta, 'ash_floor');
		return p.tile(Math.round((x0 + x1) / 2), Math.round((y0 + y1) / 2));
	}

	private construirHerreria(): void {
		const p = this.plano;
		const { x0, y0, x1, y1, puerta } = HERRERIA;
		p.rectangulo(x0, y0, x1, y1, 'stone_wall', 'ash_floor');
		this.derrumbe = p.terreno(...puerta, 'rubble');
		this.yunque = p.feature(2, -10, 'anvil');
		this.forja = p.feature(-2, -10, 'unfinished_forge');
		p.feature(2, -7, 'barrel');
		p.items(2, -7, [{ id: 'iron_ingot', cantidad: 2 }, { id: 'chunk_of_iron_ore', cantidad: 4 }]);
	}

}
