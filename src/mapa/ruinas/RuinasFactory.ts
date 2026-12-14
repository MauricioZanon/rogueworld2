import Actor from '../../entidades/Actor';
import { IdEntidad } from '../../types/types';
import RNG from '../../utils/RNG/RNG';
import { SANTUARIOS } from '../circulo/CirculoFactory';
import { botin } from '../locaciones/botin';
import { ContextoDeFabrica } from '../locaciones/contexto';
import { Plano } from '../locaciones/plano';
import Tile from '../Tile';

/** Las líneas de pared de la grilla de 3 × 3 cuartos (en x y en y): cada cuarto tiene 5 × 5 por dentro. */
const LINEAS = [-9, -3, 3, 9];
const BORDE = 9;
/** Los centros de los cuartos, en cada eje. */
const CENTROS = [-6, 0, 6];
/** El cuarto del medio, la cámara: sus paredes no se derrumban. */
const CAMARA = 3;
/** La fracción de las demás paredes que se derrumbó. */
const CHANCE_DE_DERRUMBE = 0.3;
const CHANCE_DE_HUESOS = 0.06;
/** Los sarcófagos de la cámara. */
const SARCOFAGOS = [[-1, -1], [1, -1], [-1, 1], [1, 1]];
const NO_MUERTOS: IdEntidad[] = ['esqueleto', 'zombi'];

/**
 * Unas ruinas antiguas (spec `specs/archivo/locaciones-procedurales.md`, LOCN-8): una grilla de 3 × 3 cuartos de ladrillo, con aberturas entre
 * los vecinos y hacia afuera, paredes derrumbadas, huesos y piedras. El cuarto del medio es la cámara: sus cuatro aberturas
 * son rastrillos, que levanta una palanca en otro cuarto, y adentro hay sarcófagos con botín. Entre las ruinas, `2 + nivel`
 * no muertos. En el centro de la cámara, un santuario de una escuela al azar (spec `specs/archivo/aprender-hechizos.md`, CNH-4). Los rastrillos
 * están sellados (spec `specs/archivo/barreras-magicas.md`, BML-1): hace falta romper los sellos y después la palanca.
 */
export default class RuinasFactory {

	public readonly rastrillos: Tile[] = [];
	public palanca: Tile | null = null;
	/** El santuario de la cámara (spec `specs/archivo/aprender-hechizos.md`, CNH-4), en lugar del altar. */
	public santuario: Tile | null = null;
	public readonly sarcofagos: Tile[] = [];
	public readonly noMuertos: Actor[] = [];
	private readonly plano: Plano;
	private readonly nivel: number;

	public constructor(contexto: ContextoDeFabrica) {
		this.plano = new Plano(contexto.centro);
		this.nivel = contexto.nivel;
	}

	public construir(): void {
		this.plano.despejar(-BORDE - 2, -BORDE - 2, BORDE + 2, BORDE + 2);
		this.construirCuartos();
		this.abrirPasos();
		this.derrumbarParedes();
		this.cerrarCamara();
		this.ponerPalanca();
		this.decorar();
		this.ponerNoMuertos();
		// Al final: elegirlo no cambia lo que salió del `RNG` para lo demás.
		this.santuario = this.plano.feature(0, 0, RNG.getElementoRandom(SANTUARIOS));
	}

	private construirCuartos(): void {
		for (let dx = -BORDE; dx <= BORDE; dx++) {
			for (let dy = -BORDE; dy <= BORDE; dy++) {
				if (LINEAS.includes(dx) || LINEAS.includes(dy)) {
					this.plano.terreno(dx, dy, 'pared_ladrillo');
				} else {
					this.plano.piso(dx, dy, 'piso_ladrillo');
				}
			}
		}
	}

	/** Una abertura en el medio de cada pared entre dos cuartos, y en el medio de cada lado de afuera. */
	private abrirPasos(): void {
		LINEAS.forEach((linea) => CENTROS.forEach((centro) => {
			this.plano.piso(linea, centro, 'piso_ladrillo');
			this.plano.piso(centro, linea, 'piso_ladrillo');
		}));
	}

	/** Algunas paredes que no son de la cámara pasan a ser piso, a veces con piedras sueltas. */
	private derrumbarParedes(): void {
		for (let dx = -BORDE; dx <= BORDE; dx++) {
			for (let dy = -BORDE; dy <= BORDE; dy++) {
				const tile = this.plano.tile(dx, dy);
				if (tile.terreno.id !== 'pared_ladrillo' || this.esDeLaCamara(dx, dy)) continue;
				if (RNG.getRandom() >= CHANCE_DE_DERRUMBE) continue;
				this.plano.piso(dx, dy, 'piso_ladrillo');
				if (RNG.getRandom() < 0.5) this.plano.feature(dx, dy, 'piedras_sueltas');
			}
		}
	}

	private esDeLaCamara(dx: number, dy: number): boolean {
		return Math.max(Math.abs(dx), Math.abs(dy)) <= CAMARA;
	}

	private cerrarCamara(): void {
		[[0, -CAMARA], [0, CAMARA], [-CAMARA, 0], [CAMARA, 0]].forEach(([dx, dy]) => {
			const rastrillo = this.plano.terreno(dx, dy, 'rastrillo_sellado');
			if (rastrillo) this.rastrillos.push(rastrillo);
		});
		SARCOFAGOS.forEach(([dx, dy], i) => {
			const sarcofago = this.plano.feature(dx, dy, 'sarcofago');
			// La mitad guarda algo, por su orden.
			if (i % 2 === 0) this.plano.items(dx, dy, botin(this.nivel, 1));
			this.sarcofagos.push(sarcofago);
		});
		this.plano.feature(0, 0, 'altar');
	}

	/** En el centro de uno de los otros ocho cuartos, al azar. */
	private ponerPalanca(): void {
		const cuartos = CENTROS.flatMap((x) => CENTROS.map((y) => [x, y])).filter(([x, y]) => x !== 0 || y !== 0);
		const [dx, dy] = RNG.getElementoRandom(cuartos);
		this.palanca = this.plano.feature(dx, dy, 'palanca_arriba');
	}

	private decorar(): void {
		for (let dx = -BORDE + 1; dx < BORDE; dx++) {
			for (let dy = -BORDE + 1; dy < BORDE; dy++) {
				const tile = this.plano.tile(dx, dy);
				if (this.esDeLaCamara(dx, dy) || tile.feature || tile.terreno.flags.has('INTRANSITABLE')) continue;
				if (RNG.getRandom() < CHANCE_DE_HUESOS) this.plano.feature(dx, dy, 'huesos');
			}
		}
	}

	/** En los cuartos de afuera, nunca en la cámara. */
	private ponerNoMuertos(): void {
		const afuera = (tile: Tile): boolean => {
			const { dx, dy } = this.plano.relativa(tile);
			return !this.esDeLaCamara(dx, dy) && Math.max(Math.abs(dx), Math.abs(dy)) < BORDE;
		};
		for (let i = 0; i < 2 + this.nivel; i++) {
			const dx = RNG.getElementoRandom(CENTROS.filter((c) => c !== 0));
			const dy = RNG.getElementoRandom(CENTROS);
			const [x, y] = RNG.getRandom() < 0.5 ? [dx, dy] : [dy, dx];
			const noMuerto = this.plano.actor(x, y, RNG.getElementoRandom(NO_MUERTOS), 0, 4, afuera);
			if (noMuerto) this.noMuertos.push(noMuerto);
		}
	}

}
