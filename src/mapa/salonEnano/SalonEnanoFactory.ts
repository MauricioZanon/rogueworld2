import Actor from '../../entidades/Actor';
import { TABLA_GENERAL } from '../locaciones/botin';
import { ContextoDeFabrica } from '../locaciones/contexto';
import { Plano } from '../locaciones/plano';
import { obtenerGlobal } from '../Posicion';
import { abrirPaso } from '../subsuelo/entradas';
import Tile from '../Tile';

/** El vestíbulo, en la ladera y abajo: el rectángulo de sus paredes. */
const VESTIBULO = { x0: -4, y0: -4, x1: 4, y1: 4 };
/** La puerta de piedra, al sur, y el respiradero, al oeste. */
const PUERTA: [number, number] = [0, 4];
const RESPIRADERO: [number, number][] = [[-4, -1]];
const PASILLO: [number, number][] = [[4, 0], [5, 0], [6, 0], [7, 0]];
/** El gran salón, con la forja en el medio y la escalera al fondo. */
const SALON = { x0: 7, y0: -8, x1: 23, y1: 8 };
const FORJA: [number, number] = [15, 0];
const BAJADA: [number, number] = [21, 0];
const COFRE: [number, number] = [21, -6];
const COLUMNAS: [number, number][] = [[11, -4], [11, 4], [19, -4], [19, 4], [15, -5], [15, 5]];
/** Los gólems, cada uno en su lugar. */
const GOLEMS: [number, number][] = [[13, -2], [18, 2], [20, -1], [12, 3]];
/** Los que hay en el nivel 1; cada `NIVELES_POR_GOLEM` niveles, uno más. */
const NIVELES_POR_GOLEM = 3;
/** El segundo nivel: lo que alcanzaron a cavar antes de irse. */
const FONDO = { x0: 17, y0: -4, x1: 24, y1: 4 };
/** El hueco del fondo, al este, que da a las cavernas. */
const SALIDA: [number, number] = [24, 0];

/**
 * El salón enano (LPD-1 de `specs/archivo/62-locaciones-por-nivel.md`), bajo la montaña: se entra por una puerta de roca viva (con magia o un pico rúnico) o por un respiradero en el que no
 * se cabe con mucha carga. Abajo, el gran salón, que cuidan gólems rúnicos, con la forja que dejaron encendida, y la escalera al
 * segundo subsuelo, donde quedó a medio cavar lo que sigue: dieron con las cavernas del subsuelo profundo (SUD-2 de
 * `specs/archivo/63-subsuelo-profundo.md`), y por eso se fueron.
 */
export default class SalonEnanoFactory {

	public puerta: Tile | null = null;
	public readonly respiradero: Tile[] = [];
	public escalera: Tile | null = null;
	public subida: Tile | null = null;
	public forja: Tile | null = null;
	public bajada: Tile | null = null;
	public subidaDelFondo: Tile | null = null;
	/** El hueco por el que se sale del fondo al subsuelo profundo. */
	public salida: Tile | null = null;
	public cofre: Tile | null = null;
	public readonly enemigos: Actor[] = [];
	private readonly plano: Plano;
	private readonly nivel: number;
	private readonly faccion: string;
	private readonly tabla: string;

	public constructor(contexto: ContextoDeFabrica) {
		this.plano = new Plano(contexto.centro);
		this.nivel = contexto.nivel;
		this.faccion = contexto.faccion ?? 'constructs';
		this.tabla = contexto.botin ?? TABLA_GENERAL;
	}

	public construir(): void {
		this.construirEntrada();
		this.construirSalon();
		this.construirFondo();
	}

	private construirEntrada(): void {
		const p = this.plano;
		const { x0, y0, x1, y1 } = VESTIBULO;
		p.despejar(x0 - 3, y0 - 3, x1 + 3, y1 + 3);
		p.rectangulo(x0, y0, x1, y1, 'brick_wall', 'brick_floor');
		this.puerta = p.terreno(...PUERTA, 'living_rock');
		RESPIRADERO.forEach(([dx, dy]) => this.respiradero.push(p.piso(dx, dy, 'narrow_vent')));
		this.escalera = p.feature(0, 0, 'downstairs');
		p.rectangulo(x0, y0, x1, y1, 'brick_wall', 'brick_floor', 1);
		this.subida = p.feature(0, 0, 'upstairs', 1);
	}

	private construirSalon(): void {
		const p = this.plano;
		p.rectangulo(SALON.x0, SALON.y0, SALON.x1, SALON.y1, 'brick_wall', 'brick_floor', 1);
		p.pasillo(PASILLO, 'brick_floor', 'brick_wall', 1);
		COLUMNAS.forEach(([dx, dy]) => p.terreno(dx, dy, 'brick_wall', 1));
		this.forja = p.feature(...FORJA, 'dwarven_forge', 1);
		p.feature(FORJA[0] + 1, FORJA[1] + 1, 'anvil', 1);
		this.bajada = p.feature(...BAJADA, 'downstairs', 1);
		this.cofre = p.feature(...COFRE, 'wooden_chest', 1);
		p.items(...COFRE, [{ id: 'mithril_ingot', cantidad: 2 }, { id: 'adamantine_ingot', cantidad: 1 }], 1);
		p.botin(...COFRE, this.tabla, this.nivel, 3, 1);
		const cuantos = Math.min(GOLEMS.length, 1 + Math.floor(this.nivel / NIVELES_POR_GOLEM));
		GOLEMS.slice(0, cuantos).forEach(([dx, dy]) => {
			this.enemigos.push(...p.encuentro(dx, dy, this.faccion, this.nivel, { dz: 1, aceptar: (tile) => !tile.feature }));
		});
	}

	private construirFondo(): void {
		const p = this.plano;
		p.rectangulo(FONDO.x0, FONDO.y0, FONDO.x1, FONDO.y1, 'stone_wall', 'stone_floor', 2);
		this.subidaDelFondo = p.feature(...BAJADA, 'upstairs', 2);
		p.feature(18, 3, 'loose_stones', 2);
		p.feature(18, -3, 'pile_of_bones', 2);
		p.items(18, -3, [{ id: 'orichalcum_ingot', cantidad: 1 }, { id: 'pickaxe' }], 2);
		this.salida = p.piso(...SALIDA, 'stone_floor', 2);
		const { x, y, z } = obtenerGlobal(this.salida.posicion);
		abrirPaso({ x: x + 1, y, z }, (lugar) => lugar.x > x + 1);
	}

}
