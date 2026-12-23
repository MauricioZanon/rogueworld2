import Actor from '../../entidades/Actor';
import RNG from '../../utils/RNG/RNG';
import { botin, TABLA_GENERAL } from '../locaciones/botin';
import { ContextoDeFabrica } from '../locaciones/contexto';
import { Plano } from '../locaciones/plano';
import Tile from '../Tile';

/** La tabla del libro de la cámara (spec `specs/archivo/35-aprender-hechizos.md`, CNH-3), en `botin.json`. */
const TABLA_DEL_GRIMORIO = 'grimoires';

/** El muro de la torre: los tiles a esta distancia euclídea del centro, del interior (excluido) al exterior (excluido). */
const MURO = { interior: 4.5, exterior: 5.5 };
/** La fracción del muro que se derrumbó: queda piso con piedras sueltas. */
const CHANCE_DE_HUECO = 0.25;
/** El sótano: un cuarto de piedra de 9 × 9 (con las paredes) alrededor de la escalera. */
const SOTANO = { x0: -4, y0: -4, x1: 4, y1: 4 };
/** La cámara, al este del sótano: comparte su pared oeste, donde está la puerta trabada. */
const CAMARA = { x0: 4, y0: -2, x1: 8, y1: 2 };
/**
 * El túnel que da la vuelta, del sótano a la cámara: sale de la pared norte del sótano (el primer tile, derrumbado), va hacia
 * el norte, al este y al sur, y entra a la cámara por su pared norte.
 */
const TUNEL: [number, number][] = [
	[0, -4], [0, -5], [0, -6], [1, -6], [2, -6], [3, -6], [4, -6], [5, -6], [6, -6], [6, -5], [6, -4], [6, -3], [6, -2],
];

/**
 * Una torre en ruinas (spec `specs/archivo/30-locaciones-procedurales.md`, LOCN-7). En la superficie, un muro circular de piedra con huecos y piedras
 * sueltas, la entrada al sur y la escalera en el centro. Abajo, un sótano con `nivel` grupos de guardianes (esqueletos) y, al este, la cámara con un
 * cofre y un grimorio (spec `specs/archivo/35-aprender-hechizos.md`, CNH-4): su puerta está trabada del lado de la cámara, así que se entra
 * rompiéndola o por un túnel tapado por un derrumbe.
 * Bajo tierra, las paredes solo reemplazan a lo intransitable.
 */
export default class TorreFactory {

	public escalera: Tile | null = null;
	public subida: Tile | null = null;
	public puerta: Tile | null = null;
	public derrumbe: Tile | null = null;
	public cofre: Tile | null = null;
	/** El tile de la cámara con el grimorio, junto al cofre. */
	public grimorio: Tile | null = null;
	public readonly enemigos: Actor[] = [];
	private readonly plano: Plano;
	private readonly nivel: number;
	private readonly faccion: string;
	private readonly tabla: string;

	public constructor(contexto: ContextoDeFabrica) {
		this.plano = new Plano(contexto.centro);
		this.nivel = contexto.nivel;
		this.faccion = contexto.faccion ?? 'undead';
		this.tabla = contexto.botin ?? TABLA_GENERAL;
	}

	public construir(): void {
		this.construirMuro();
		this.construirSotano();
		this.construirCamara();
		this.excavarTunel();
		this.ponerEnemigos();
		this.ponerGrimorio();
	}

	/** Un grimorio al azar en el suelo de la cámara, junto al cofre (al final: no cambia lo que salió del `RNG` para lo demás). */
	private ponerGrimorio(): void {
		const { x1 } = CAMARA;
		this.grimorio = this.plano.items(x1 - 1, 1, botin(TABLA_DEL_GRIMORIO, this.nivel, 1), 1);
	}

	private construirMuro(): void {
		const p = this.plano;
		p.despejar(-8, -8, 8, 8);
		for (let dx = -6; dx <= 6; dx++) {
			for (let dy = -6; dy <= 6; dy++) {
				const distancia = Math.hypot(dx, dy);
				if (distancia < MURO.interior) {
					p.piso(dx, dy, 'stone_floor');
				} else if (distancia < MURO.exterior) {
					const entrada = dx === 0 && dy > 0;
					if (entrada || RNG.getRandom() < CHANCE_DE_HUECO) {
						p.piso(dx, dy, 'stone_floor');
						if (!entrada) p.feature(dx, dy, 'loose_stones');
					} else {
						p.terreno(dx, dy, 'stone_wall');
					}
				}
			}
		}
		this.escalera = p.feature(0, 0, 'downstairs');
	}

	private construirSotano(): void {
		const p = this.plano;
		const { x0, y0, x1, y1 } = SOTANO;
		p.rectangulo(x0, y0, x1, y1, 'stone_wall', 'stone_floor', 1);
		this.subida = p.feature(0, 0, 'upstairs', 1);
	}

	private construirCamara(): void {
		const p = this.plano;
		const { x0, y0, x1, y1 } = CAMARA;
		p.rectangulo(x0, y0, x1, y1, 'stone_wall', 'stone_floor', 1);
		// La tranca, del lado de la cámara (al este de la puerta).
		this.puerta = p.terreno(x0, 0, 'barred_door_east', 1);
		this.cofre = p.feature(x1 - 1, 0, 'wooden_chest', 1);
		p.botin(x1 - 1, 0, this.tabla, this.nivel, this.nivel + 1, 1);
	}

	private excavarTunel(): void {
		const p = this.plano;
		TUNEL.forEach(([dx, dy]) => p.piso(dx, dy, 'stone_floor', 1));
		const [primero] = TUNEL;
		this.derrumbe = p.terreno(primero[0], primero[1], 'rubble', 1);
	}

	/** Los guardianes del sótano, en pisos libres que no son la escalera. */
	private ponerEnemigos(): void {
		const { x0, y0, x1, y1 } = SOTANO;
		for (let i = 0; i < this.nivel; i++) {
			const dx = RNG.getRandomEntre(x0 + 1, x1 - 1);
			const dy = RNG.getRandomEntre(y0 + 1, y1 - 1);
			this.enemigos.push(...this.plano.encuentro(dx, dy, this.faccion, this.nivel, {
				dz: 1, radio: 3, rol: 'guardianes', aceptar: (tile) => tile !== this.subida && this.enElSotano(tile),
			}));
		}
	}

	private enElSotano(tile: Tile): boolean {
		const { dx, dy, dz } = this.plano.relativa(tile);
		return dz === 1 && dx > SOTANO.x0 && dx < SOTANO.x1 && dy > SOTANO.y0 && dy < SOTANO.y1;
	}

}
