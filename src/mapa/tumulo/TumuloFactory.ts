import Actor from '../../entidades/Actor';
import RNG from '../../utils/RNG/RNG';
import { TABLA_GENERAL } from '../locaciones/botin';
import { ContextoDeFabrica } from '../locaciones/contexto';
import { Plano } from '../locaciones/plano';
import Tile from '../Tile';

/** El montículo de tierra: hasta qué distancia euclídea del centro llega. */
const MONTICULO = 9.5;
/** La antecámara de ladrillo, en el medio, con la puerta sellada al sur, y el pasillo que lleva a ella. */
const ANTECAMARA = 3;
/** La entrada lateral, al oeste: lo que se derrumbó, y la otra escalera. */
const DERRUMBE: [number, number][] = [[-9, 0], [-8, 0], [-7, 0]];
const ESCALERA_LATERAL: [number, number] = [-5, 0];
/** Bajo tierra, los dos pasillos que bajan a las criptas, y los pozos de estacas de cada uno (por su orden). */
const PASILLO: [number, number][] = [[0, 3], [0, 4], [0, 5], [0, 6], [0, 7], [0, 8]];
const PASILLO_LATERAL: [number, number][] = [[-5, 0], [-5, 1], [-5, 2], [-5, 3], [-5, 4], [-5, 5], [-5, 6], [-5, 7], [-5, 8]];
const POZOS: [number, number][] = [[0, 5], [0, 7], [-5, 3], [-5, 6]];
const CRIPTAS = { x0: -9, y0: 8, x1: 9, y1: 16 };
const CAMARA = { x0: -5, y0: 16, x1: 5, y1: 24 };
const SEÑOR: [number, number] = [0, 21];
const COFRE: [number, number] = [0, 23];
/** Los nichos de las criptas. */
const SARCOFAGOS: [number, number][] = [[-8, 9], [-8, 12], [-8, 15], [8, 9], [8, 12], [8, 15]];
const PUESTOS: [number, number][] = [[0, 0], [-3, -1], [3, -1], [-3, -3], [3, -3], [0, -3], [-2, 1], [2, 1]];
/** Los libros que se enterraron con él: uno de los dos, del escalón de los metales profundos. */
const LIBROS = ['deep_kings_pattern_book', 'treatise_on_the_deep_metals'] as const;

/**
 * El túmulo real (LPC-2 de `specs/archivo/62-locaciones-por-nivel.md`): un montículo con una antecámara cerrada por una puerta sellada y, del otro lado, una entrada lateral derrumbada que se
 * despeja con un buen pico: las dos bajan a las criptas por pasillos con pozos de estacas. En las criptas hay guerreros esqueleto y espectros, y al
 * fondo, la cámara del señor del túmulo (el jefe, con su espada de escarcha) y un cofre con un libro de los metales profundos. Todo entre paredes de
 * ladrillo, que no se cavan.
 */
export default class TumuloFactory {

	public sello: Tile | null = null;
	public readonly derrumbe: Tile[] = [];
	public escalera: Tile | null = null;
	public escaleraLateral: Tile | null = null;
	public subida: Tile | null = null;
	public subidaLateral: Tile | null = null;
	public readonly pozos: Tile[] = [];
	public cofre: Tile | null = null;
	/** Los de las criptas. */
	public readonly enemigos: Actor[] = [];
	/** El señor del túmulo y los suyos, en la cámara. */
	public readonly corte: Actor[] = [];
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
		this.construirMonticulo();
		this.construirCriptas();
		this.ponerEnemigos();
	}

	private construirMonticulo(): void {
		const p = this.plano;
		const hasta = Math.ceil(MONTICULO);
		p.despejar(-hasta - 2, -hasta - 2, hasta + 2, hasta + 2);
		for (let dx = -hasta; dx <= hasta; dx++) {
			for (let dy = -hasta; dy <= hasta; dy++) {
				if (Math.hypot(dx, dy) < MONTICULO) p.terreno(dx, dy, 'dirt_wall');
			}
		}
		p.rectangulo(-ANTECAMARA, -ANTECAMARA, ANTECAMARA, ANTECAMARA, 'brick_wall', 'brick_floor');
		// El pasillo de afuera, entre paredes de ladrillo.
		for (let dy = ANTECAMARA + 1; dy <= hasta; dy++) {
			p.piso(0, dy, 'stone_floor');
			if (dy < MONTICULO) [-1, 1].forEach((dx) => p.terreno(dx, dy, 'brick_wall'));
		}
		this.sello = p.terreno(0, ANTECAMARA, 'sealed_door');
		this.escalera = p.feature(0, 0, 'downstairs');
		// La entrada lateral: el derrumbe y un hueco con la escalera, también entre ladrillo.
		for (let dx = -9; dx <= -ANTECAMARA - 1; dx++) {
			[-1, 1].forEach((dy) => p.terreno(dx, dy, 'brick_wall'));
		}
		p.terreno(-ANTECAMARA - 1, 0, 'brick_wall');
		p.piso(-6, 0, 'stone_floor');
		p.piso(...ESCALERA_LATERAL, 'stone_floor');
		DERRUMBE.forEach(([dx, dy]) => this.derrumbe.push(p.terreno(dx, dy, 'collapsed_passage')));
		this.escaleraLateral = p.feature(...ESCALERA_LATERAL, 'downstairs');
	}

	private construirCriptas(): void {
		const p = this.plano;
		p.rectangulo(-ANTECAMARA, -ANTECAMARA, ANTECAMARA, ANTECAMARA, 'brick_wall', 'brick_floor', 1);
		p.rectangulo(CRIPTAS.x0, CRIPTAS.y0, CRIPTAS.x1, CRIPTAS.y1, 'brick_wall', 'brick_floor', 1);
		p.rectangulo(CAMARA.x0, CAMARA.y0, CAMARA.x1, CAMARA.y1, 'brick_wall', 'brick_floor', 1);
		p.pasillo(PASILLO, 'brick_floor', 'brick_wall', 1);
		p.pasillo(PASILLO_LATERAL, 'brick_floor', 'brick_wall', 1);
		POZOS.forEach(([dx, dy]) => this.pozos.push(p.feature(dx, dy, 'spiked_pit', 1)));
		this.subida = p.feature(0, 0, 'upstairs', 1);
		this.subidaLateral = p.feature(...ESCALERA_LATERAL, 'upstairs', 1);
		p.terreno(0, CAMARA.y0, 'closed_door', 1);
		SARCOFAGOS.forEach(([dx, dy], i) => {
			p.feature(dx, dy, 'sarcophagus', 1);
			if (i % 2 === 0) p.botin(dx, dy, this.tabla, this.nivel, 1, 1);
		});
		this.cofre = p.feature(...COFRE, 'sarcophagus', 1);
		p.items(...COFRE, [{ id: RNG.getElementoRandom([...LIBROS]) }], 1);
		p.botin(...COFRE, this.tabla, this.nivel + 1, 3, 1);
	}

	private ponerEnemigos(): void {
		const p = this.plano;
		const en = ({ x0, y0, x1, y1 }: typeof CRIPTAS) => (tile: Tile): boolean => {
			const { dx, dy } = p.relativa(tile);
			return !tile.feature && dx > x0 && dx < x1 && dy > y0 && dy < y1;
		};
		for (let i = 0; i < this.nivel - 2; i++) {
			const [dx, dy] = SARCOFAGOS[i % SARCOFAGOS.length];
			this.enemigos.push(...p.encuentro(dx, dy, this.faccion, this.nivel, { dz: 1, rol: 'guardianes', aceptar: en(CRIPTAS) }));
		}
		this.enemigos.push(...p.grupo(0, 12, 'restless_wraith', this.nivel, { dz: 1, aceptar: en(CRIPTAS) }));
		this.corte.push(...p.grupo(...SEÑOR, 'barrow_court', this.nivel, { dz: 1, puestos: PUESTOS, aceptar: en(CAMARA) }));
	}

}
