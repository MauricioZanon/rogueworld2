import Actor from '../../entidades/Actor';
import RNG from '../../utils/RNG/RNG';
import { botin, TABLA_GENERAL } from '../locaciones/botin';
import { ContextoDeFabrica } from '../locaciones/contexto';
import { Plano } from '../locaciones/plano';
import Tile from '../Tile';

/** Las murallas: la de afuera, un cuadrado de lado 2 × MURALLA + 1, y la del patio de adentro. */
const MURALLA = 22;
const PATIO = 12;
/** La fracción de las murallas que se vino abajo. */
const CHANCE_DE_HUECO = 0.12;
/** El torreón, en el medio, con la escalera. */
const TORREON = 4;
/** La torre de los caballeros, en la esquina del noreste. */
const TORRE = { x0: 13, y0: -21, x1: 21, y1: -14 };
const CABALLEROS: [number, number] = [17, -18];
/** Los patios donde andan los no muertos. */
const PATIOS: [number, number][] = [[-17, 0], [0, 17], [-17, -17], [17, 5], [0, -17], [-17, 17], [8, 8], [-8, -8]];
/** El sótano inundado y, al este, lo que cierra la cámara: el sello, la roca viva y el pasaje. */
const SOTANO = { x0: -7, y0: -5, x1: 4, y1: 5 };
const SELLO = 4;
const TILES_DE_ROCA = 2;
const TILES_INUNDADOS = 6;
const CAMARA = { ancho: 8, alto: 4 };
const PUESTOS: [number, number][] = [[0, 0], [-3, -2], [-3, 2], [-2, 0], [-1, -2], [-1, 2], [-4, 0]];

/**
 * La ciudadela en ruinas (LPD-3 de `specs/archivo/62-locaciones-por-nivel.md`), la más grande: dos murallas de mampostería con brechas, patios llenos de no muertos, una torre tomada por
 * caballeros desertores y, en el medio, el torreón. Debajo, un sótano medio inundado y una cámara cerrada por un sello, dos tiles de roca viva y un
 * pasaje inundado a oscuras, con el mejor botín que hay. El ladrillo de abajo no se cava.
 */
export default class CiudadelaFactory {

	public escalera: Tile | null = null;
	public subida: Tile | null = null;
	public sello: Tile | null = null;
	public readonly rocaViva: Tile[] = [];
	public readonly pasaje: Tile[] = [];
	public cofre: Tile | null = null;
	public cofreDeLaTorre: Tile | null = null;
	/** Los de los patios. */
	public readonly enemigos: Actor[] = [];
	public readonly caballeros: Actor[] = [];
	/** Los de la cámara. */
	public readonly guardianes: Actor[] = [];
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
		this.construirMurallas();
		this.construirTorre();
		this.construirTorreon();
		this.construirSotano();
		this.construirCamara(this.construirPaso());
		this.ponerEnemigos();
	}

	private construirMurallas(): void {
		const p = this.plano;
		p.despejar(-MURALLA - 2, -MURALLA - 2, MURALLA + 2, MURALLA + 2);
		[MURALLA, PATIO].forEach((radio) => {
			for (let i = -radio; i <= radio; i++) {
				([[i, -radio], [i, radio], [-radio, i], [radio, i]] as const).forEach(([dx, dy]) => {
					// La entrada, al sur de cada una; y los huecos, con lo que cayó.
					if (dy === radio && Math.abs(dx) <= 1) {
						p.piso(dx, dy, 'stone_floor');
					} else if (RNG.getRandom() < CHANCE_DE_HUECO) {
						p.piso(dx, dy, 'stone_floor');
						p.feature(dx, dy, 'loose_stones');
					} else {
						p.terreno(dx, dy, 'masonry_wall');
					}
				});
			}
		});
		for (let dx = -PATIO + 1; dx < PATIO; dx++) {
			for (let dy = -PATIO + 1; dy < PATIO; dy++) p.piso(dx, dy, 'stone_floor');
		}
	}

	private construirTorre(): void {
		const p = this.plano;
		const { x0, y0, x1, y1 } = TORRE;
		p.rectangulo(x0, y0, x1, y1, 'masonry_wall', 'brick_floor');
		p.terreno(CABALLEROS[0], y1, 'closed_door');
		p.feature(x0 + 1, y0 + 1, 'straw_bed');
		p.feature(x0 + 3, y0 + 1, 'straw_bed');
		p.feature(x0 + 1, y1 - 1, 'brazier');
		this.cofreDeLaTorre = p.feature(x1 - 1, y0 + 1, 'wooden_chest');
		p.botin(x1 - 1, y0 + 1, this.tabla, this.nivel, 3);
	}

	private construirTorreon(): void {
		const p = this.plano;
		p.rectangulo(-TORREON, -TORREON, TORREON, TORREON, 'masonry_wall', 'brick_floor');
		p.terreno(0, TORREON, 'closed_door');
		this.escalera = p.feature(0, 0, 'downstairs');
	}

	private construirSotano(): void {
		const p = this.plano;
		p.rectangulo(SOTANO.x0, SOTANO.y0, SOTANO.x1, SOTANO.y1, 'brick_wall', 'brick_floor', 1);
		// El agua, del lado de adentro: la escalera y el sello quedan en seco.
		for (let dx = SOTANO.x0 + 1; dx < -1; dx++) {
			for (let dy = SOTANO.y0 + 1; dy < SOTANO.y1; dy++) p.piso(dx, dy, 'shallow_water', 1);
		}
		this.subida = p.feature(0, 0, 'upstairs', 1);
	}

	/** El sello, la roca viva y el pasaje inundado, entre paredes. Devuelve el `dx` de la entrada a la cámara. */
	private construirPaso(): number {
		const p = this.plano;
		const fin = SELLO + 1 + TILES_DE_ROCA + TILES_INUNDADOS;
		p.pasillo(Array.from({ length: fin - SELLO }, (_, i) => [SELLO + i, 0] as const), 'brick_floor', 'brick_wall', 1);
		this.sello = p.terreno(SELLO, 0, 'sealed_door', 1);
		for (let dx = SELLO + 1; dx < fin; dx++) {
			const esRoca = dx <= SELLO + TILES_DE_ROCA;
			(esRoca ? this.rocaViva : this.pasaje).push(p.terreno(dx, 0, esRoca ? 'living_rock' : 'flooded_passage', 1));
		}
		return fin;
	}

	private construirCamara(entrada: number): void {
		const p = this.plano;
		const este = entrada + CAMARA.ancho + 1;
		p.rectangulo(entrada, -CAMARA.alto, este, CAMARA.alto, 'brick_wall', 'brick_floor', 1);
		p.piso(entrada, 0, 'brick_floor', 1);
		const fondo = este - 1;
		this.cofre = p.feature(fondo, 0, 'wooden_chest', 1);
		p.items(fondo, 0, [{ id: 'adamantine_ingot', cantidad: 2 }, { id: 'orichalcum_ingot', cantidad: 2 }, ...botin('magic', this.nivel, 3)], 1);
		p.botin(fondo, 0, this.tabla, this.nivel, 5, 1);
		const adentro = (tile: Tile): boolean => {
			const { dx, dy } = p.relativa(tile);
			return !tile.feature && dx > entrada && dx < este && Math.abs(dy) < CAMARA.alto;
		};
		this.guardianes.push(...p.encuentro(fondo - 1, 0, this.faccion, this.nivel, { dz: 1, rol: 'jefe', puestos: PUESTOS, aceptar: adentro }));
	}

	private ponerEnemigos(): void {
		const p = this.plano;
		for (let i = 0; i < this.nivel; i++) {
			const [dx, dy] = PATIOS[i % PATIOS.length];
			const rol = i % 2 === 0 ? 'errantes' : 'guardianes';
			this.enemigos.push(...p.encuentro(dx, dy, this.faccion, this.nivel, { rol, aceptar: (tile) => !tile.feature }));
		}
		const enLaTorre = (tile: Tile): boolean => {
			const { dx, dy } = p.relativa(tile);
			return !tile.feature && dx > TORRE.x0 && dx < TORRE.x1 && dy > TORRE.y0 && dy < TORRE.y1;
		};
		this.caballeros.push(...p.grupo(...CABALLEROS, 'deserters', this.nivel, { aceptar: enLaTorre }));
	}

}
