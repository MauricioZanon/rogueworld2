import Actor from '../../entidades/Actor';
import { nombreAlAzar } from '../../entidades/creacion/creacion';
import { prepararReposicion } from '../../entidades/reposicion';
import RNG from '../../utils/RNG/RNG';
import { ContextoDeFabrica } from '../locaciones/contexto';
import { ItemDelPlano, Plano } from '../locaciones/plano';
import Tile from '../Tile';

const EN_EL_COFRE: ItemDelPlano[] = [
	{ id: 'bandage', cantidad: 3 },
	{ id: 'healing_herb', cantidad: 2 },
	{ id: 'sprig_of_yarrow', cantidad: 3 },
	{ id: 'antidote' },
];
const EN_EL_ALTAR: ItemDelPlano[] = [{ id: 'healing_potion' }];
/** Donde puede crecer la milenrama: un anillo alrededor de la choza. */
const HUERTA = [[-4, -4], [0, -4], [4, -4], [-4, 0], [4, 0], [-4, 4], [4, 4], [-3, 5], [3, 5], [5, -2], [-5, 2]];
const CHANCE_DE_MILENRAMA = 0.6;

/**
 * Una ermita (spec `specs/archivo/30-locaciones-procedurales.md`, LOCN-4), sin enemigos: una choza de piedra de 3 × 3 por dentro, con la puerta al
 * sur, una cama, un brasero encendido, un altar con una poción y un cofre con vendas y hierbas; alrededor, milenrama. Adentro vive
 * el ermitaño, que enseña hechizos (spec `specs/archivo/35-aprender-hechizos.md`, CNH-5).
 */
export default class ErmitaFactory {

	public cama: Tile | null = null;
	public brasero: Tile | null = null;
	public altar: Tile | null = null;
	public cofre: Tile | null = null;
	public readonly milenrama: Tile[] = [];
	/** El que vive en la ermita: un maestro de hechizos (spec `specs/archivo/35-aprender-hechizos.md`, CNH-5). */
	public ermitano: Actor | null = null;
	private readonly plano: Plano;

	public constructor(contexto: ContextoDeFabrica) {
		this.plano = new Plano(contexto.centro);
	}

	public construir(): void {
		const p = this.plano;
		p.despejar(-7, -7, 7, 7);
		p.rectangulo(-2, -2, 2, 2, 'stone_wall', 'stone_floor');
		p.terreno(0, 2, 'closed_door');
		this.cama = p.feature(-1, -1, 'straw_bed');
		this.brasero = p.feature(0, -1, 'brazier');
		this.altar = p.feature(1, -1, 'altar');
		p.items(1, -1, EN_EL_ALTAR);
		this.cofre = p.feature(1, 1, 'wooden_chest');
		p.items(1, 1, EN_EL_COFRE);
		HUERTA.forEach(([dx, dy]) => {
			const tile = p.tile(dx, dy);
			if (RNG.getRandom() >= CHANCE_DE_MILENRAMA || tile.feature || tile.terreno.flags.has('INTRANSITABLE') || tile.terreno.flags.has('AGUA')) return;
			this.milenrama.push(p.feature(dx, dy, 'yarrow_plant'));
		});
		this.ponerErmitano();
	}

	/** Con la cama de hogar y el altar de trabajo, dentro de la choza (al final: no cambia lo que salió del `RNG` para lo demás). */
	private ponerErmitano(): void {
		const p = this.plano;
		const dentro = (tile: Tile): boolean => {
			const { dx, dy } = p.relativa(tile);
			return Math.abs(dx) <= 1 && Math.abs(dy) <= 1;
		};
		const ermitano = p.actor(0, 0, 'hermit', 0, 2, dentro, { raza: 'human', nombre: nombreAlAzar('human', (n) => RNG.getRandomHasta(n)) });
		if (!ermitano) return;
		ermitano.aiComp.hogar = p.posicion(-1, -1);
		ermitano.aiComp.trabajo = p.posicion(0, 0);
		// Repone cada semana lo de sus datos (RNM-1 de `specs/archivo/53-renovacion-del-mundo.md`).
		prepararReposicion(ermitano);
		this.ermitano = ermitano;
	}

}
