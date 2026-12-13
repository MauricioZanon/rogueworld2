import Actor from '../../entidades/Actor';
import { nombreAlAzar } from '../../entidades/creacion/creacion';
import RNG from '../../utils/RNG/RNG';
import { ContextoDeFabrica } from '../locaciones/contexto';
import { ItemDelPlano, Plano } from '../locaciones/plano';
import Tile from '../Tile';

const EN_EL_COFRE: ItemDelPlano[] = [
	{ id: 'venda', cantidad: 3 },
	{ id: 'hierba_curativa', cantidad: 2 },
	{ id: 'milenrama', cantidad: 3 },
	{ id: 'antidoto' },
];
const EN_EL_ALTAR: ItemDelPlano[] = [{ id: 'pocion_curacion' }];
/** Donde puede crecer la milenrama: un anillo alrededor de la choza. */
const HUERTA = [[-4, -4], [0, -4], [4, -4], [-4, 0], [4, 0], [-4, 4], [4, 4], [-3, 5], [3, 5], [5, -2], [-5, 2]];
const CHANCE_DE_MILENRAMA = 0.6;

/**
 * Una ermita (spec `specs/archivo/locaciones-procedurales.md`, LOCN-4), sin enemigos: una choza de piedra de 3 × 3 por dentro, con la puerta al
 * sur, una cama, un brasero encendido, un altar con una poción y un cofre con vendas y hierbas; alrededor, milenrama. Adentro vive
 * el ermitaño, que enseña hechizos (spec `specs/archivo/aprender-hechizos.md`, CNH-5).
 */
export default class ErmitaFactory {

	public cama: Tile | null = null;
	public brasero: Tile | null = null;
	public altar: Tile | null = null;
	public cofre: Tile | null = null;
	public readonly milenrama: Tile[] = [];
	/** El que vive en la ermita: un maestro de hechizos (spec `specs/archivo/aprender-hechizos.md`, CNH-5). */
	public ermitano: Actor | null = null;
	private readonly plano: Plano;

	public constructor(contexto: ContextoDeFabrica) {
		this.plano = new Plano(contexto.centro);
	}

	public construir(): void {
		const p = this.plano;
		p.despejar(-7, -7, 7, 7);
		p.rectangulo(-2, -2, 2, 2, 'pared_piedra', 'piso_piedra');
		p.terreno(0, 2, 'puerta_cerrada');
		this.cama = p.feature(-1, -1, 'cama');
		this.brasero = p.feature(0, -1, 'brasero');
		this.altar = p.feature(1, -1, 'altar');
		p.items(1, -1, EN_EL_ALTAR);
		this.cofre = p.feature(1, 1, 'cofre');
		p.items(1, 1, EN_EL_COFRE);
		HUERTA.forEach(([dx, dy]) => {
			const tile = p.tile(dx, dy);
			if (RNG.getRandom() >= CHANCE_DE_MILENRAMA || tile.feature || tile.terreno.flags.has('INTRANSITABLE') || tile.terreno.flags.has('AGUA')) return;
			this.milenrama.push(p.feature(dx, dy, 'planta_milenrama'));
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
		const ermitano = p.actor(0, 0, 'ermitano', 0, 2, dentro, { raza: 'humano', nombre: nombreAlAzar('humano', (n) => RNG.getRandomHasta(n)) });
		if (!ermitano) return;
		ermitano.aiComp.hogar = p.posicion(-1, -1);
		ermitano.aiComp.trabajo = p.posicion(0, 0);
		this.ermitano = ermitano;
	}

}
